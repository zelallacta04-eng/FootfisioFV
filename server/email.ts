// Envío de correos de confirmación mediante Mailjet (https://www.mailjet.com) o Brevo (https://www.brevo.com).
// Es opcional: si no hay configuración, la cita se guarda igual y simplemente no se envía correo.

export type AppointmentEmail = {
  to: string
  patientName: string
  start: Date
  specialist: string
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string))

const provider = (): 'mailjet' | 'brevo' | null => {
  if (!Netlify.env.get('MAIL_FROM_EMAIL')) return null
  if (Netlify.env.get('MAILJET_API_KEY') && Netlify.env.get('MAILJET_SECRET_KEY')) return 'mailjet'
  if (Netlify.env.get('BREVO_API_KEY')) return 'brevo'
  return null
}
export const emailConfigured = () => provider() !== null

// Límite sencillo en memoria para que el formulario público no se use para enviar spam a terceros.
const recentByRecipient = new Map<string, number>()
const recentByClient = new Map<string, number[]>()
export const canSendEmail = (recipient: string, client: string, now = Date.now()) => {
  const last = recentByRecipient.get(recipient)
  if (last && now - last < 10 * 60 * 1000) return false
  const hits = (recentByClient.get(client) || []).filter(time => now - time < 60 * 60 * 1000)
  if (hits.length >= 5) { recentByClient.set(client, hits); return false }
  hits.push(now)
  recentByClient.set(client, hits)
  recentByRecipient.set(recipient, now)
  return true
}

export function buildAppointmentEmail({ patientName, start, specialist }: Omit<AppointmentEmail, 'to'>) {
  const timeZone = 'America/Lima'
  const date = start.toLocaleDateString('es-PE', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time = start.toLocaleTimeString('es-PE', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })
  const clinic = Netlify.env.get('MAIL_FROM_NAME') || 'FootFisio'
  const subject = `${clinic}: hemos registrado tu solicitud de cita`
  const text = [
    `Hola ${patientName},`,
    '',
    'Hemos registrado tu solicitud de cita en ' + clinic + '.',
    '',
    `Fecha: ${date}`,
    `Hora: ${time}`,
    `Especialista: ${specialist}`,
    '',
    'Tu cita está pendiente: el equipo de recepción la confirmará y se pondrá en contacto contigo si hace falta cambiar el horario.',
    '',
    'Si no solicitaste esta cita, puedes ignorar este mensaje.',
    clinic,
  ].join('\n')
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#162d20;line-height:1.6">
<h2 style="color:#2d6a4f;margin:0 0 12px">Hemos registrado tu solicitud</h2>
<p>Hola <strong>${escapeHtml(patientName)}</strong>,</p>
<p>Recibimos tu solicitud de cita en ${escapeHtml(clinic)}:</p>
<table style="border-collapse:collapse;background:#f0f4f1;border-radius:10px;width:100%">
<tr><td style="padding:10px 14px;color:#6b8c78">Fecha</td><td style="padding:10px 14px"><strong>${escapeHtml(date)}</strong></td></tr>
<tr><td style="padding:10px 14px;color:#6b8c78">Hora</td><td style="padding:10px 14px"><strong>${escapeHtml(time)}</strong></td></tr>
<tr><td style="padding:10px 14px;color:#6b8c78">Especialista</td><td style="padding:10px 14px"><strong>${escapeHtml(specialist)}</strong></td></tr>
</table>
<p>Tu cita queda <strong>pendiente</strong>: recepción la confirmará y te contactará si es necesario cambiar el horario.</p>
<p style="font-size:12px;color:#6b8c78">Si no solicitaste esta cita, puedes ignorar este mensaje.</p>
</div>`
  return { subject, text, html }
}

// Devuelve true solo si el proveedor aceptó el mensaje. Nunca lanza errores: un fallo de correo no debe romper la cita.
export async function sendAppointmentEmail(input: AppointmentEmail): Promise<boolean> {
  const which = provider()
  const fromEmail = Netlify.env.get('MAIL_FROM_EMAIL')
  if (!which || !fromEmail) return false
  const fromName = Netlify.env.get('MAIL_FROM_NAME') || 'FootFisio'
  const { subject, text, html } = buildAppointmentEmail(input)
  try {
    let response: Response
    if (which === 'mailjet') {
      const credentials = btoa(`${Netlify.env.get('MAILJET_API_KEY')}:${Netlify.env.get('MAILJET_SECRET_KEY')}`)
      response = await fetch('https://api.mailjet.com/v3.1/send', {
        method: 'POST',
        headers: { authorization: `Basic ${credentials}`, 'content-type': 'application/json' },
        body: JSON.stringify({ Messages: [{ From: { Email: fromEmail, Name: fromName }, To: [{ Email: input.to, Name: input.patientName }], Subject: subject, TextPart: text, HTMLPart: html }] }),
      })
    } else {
      response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': Netlify.env.get('BREVO_API_KEY') as string, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: fromName, email: fromEmail }, to: [{ email: input.to, name: input.patientName }], subject, htmlContent: html, textContent: text }),
      })
    }
    if (!response.ok) console.error(`[email] ${which} respondió`, response.status, (await response.text().catch(() => '')).slice(0, 300))
    return response.ok
  } catch (error) {
    console.error(`[email] No se pudo contactar con ${which}:`, error instanceof Error ? error.message : error)
    return false
  }
}
