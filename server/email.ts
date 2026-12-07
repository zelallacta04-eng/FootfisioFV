// Envío de correos de confirmación mediante Brevo (https://www.brevo.com).
// Es opcional: si no hay configuración, la cita se guarda igual y simplemente no se envía correo.

export type AppointmentEmail = {
  to: string
  patientName: string
  start: Date
  specialist: string
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] as string))

export const emailConfigured = () => Boolean(Netlify.env.get('MAIL_FROM_EMAIL') && Netlify.env.get('BREVO_API_KEY'))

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

const formatWhen = (start: Date) => {
  const timeZone = 'America/Lima'
  return {
    date: start.toLocaleDateString('es-PE', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    time: start.toLocaleTimeString('es-PE', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }),
  }
}

export function buildAppointmentEmail({ patientName, start, specialist }: Omit<AppointmentEmail, 'to'>) {
  const { date, time } = formatWhen(start)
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

// Correo que envía recepción al confirmar o cancelar una cita. Tampoco incluye el motivo clínico.
export type AppointmentStatusEmail = AppointmentEmail & { status: 'Confirmada' | 'Cancelada' | 'Reprogramada' }

export function buildAppointmentStatusEmail({ patientName, start, specialist, status }: Omit<AppointmentStatusEmail, 'to'>) {
  const { date, time } = formatWhen(start)
  const clinic = Netlify.env.get('MAIL_FROM_NAME') || 'FootFisio'
  const confirmed = status === 'Confirmada'
  const rescheduled = status === 'Reprogramada'
  const subject = rescheduled ? `${clinic}: tu cita fue reprogramada` : confirmed ? `${clinic}: tu cita está confirmada` : `${clinic}: tu cita fue cancelada`
  const intro = rescheduled ? `Tu cita en ${clinic} fue reprogramada. Estos son los datos del nuevo horario.` : confirmed ? `Tu cita en ${clinic} está confirmada.` : `Tu cita en ${clinic} fue cancelada.`
  const outro = rescheduled
    ? 'Si este horario no te sirve, comunícate con recepción para acordar otro.'
    : confirmed
    ? 'Te esperamos. Si no puedes asistir, avísanos con anticipación para ofrecer ese horario a otra persona.'
    : 'Si quieres reprogramarla, solicita una nueva cita en nuestra página o comunícate con recepción.'
  const text = [`Hola ${patientName},`, '', intro, '', `Fecha: ${date}`, `Hora: ${time}`, `Especialista: ${specialist}`, '', outro, clinic].join('\n')
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#162d20;line-height:1.6">
<h2 style="color:${confirmed ? '#2d6a4f' : rescheduled ? '#92400e' : '#b91c1c'};margin:0 0 12px">${rescheduled ? 'Tu cita fue reprogramada' : confirmed ? 'Tu cita está confirmada' : 'Tu cita fue cancelada'}</h2>
<p>Hola <strong>${escapeHtml(patientName)}</strong>,</p>
<p>${escapeHtml(intro)}</p>
<table style="border-collapse:collapse;background:#f0f4f1;border-radius:10px;width:100%">
<tr><td style="padding:10px 14px;color:#6b8c78">Fecha</td><td style="padding:10px 14px"><strong>${escapeHtml(date)}</strong></td></tr>
<tr><td style="padding:10px 14px;color:#6b8c78">Hora</td><td style="padding:10px 14px"><strong>${escapeHtml(time)}</strong></td></tr>
<tr><td style="padding:10px 14px;color:#6b8c78">Especialista</td><td style="padding:10px 14px"><strong>${escapeHtml(specialist)}</strong></td></tr>
</table>
<p>${escapeHtml(outro)}</p>
</div>`
  return { subject, text, html }
}

// Devuelve true solo si Brevo aceptó el mensaje. Nunca lanza errores: un fallo de correo no debe romper la cita.
async function sendViaBrevo(to: string, toName: string, { subject, text, html }: { subject: string; text: string; html: string }): Promise<boolean> {
  const apiKey = Netlify.env.get('BREVO_API_KEY')
  const fromEmail = Netlify.env.get('MAIL_FROM_EMAIL')
  if (!apiKey || !fromEmail) return false
  const fromName = Netlify.env.get('MAIL_FROM_NAME') || 'FootFisio'
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: fromName, email: fromEmail }, to: [{ email: to, name: toName }], subject, htmlContent: html, textContent: text }),
    })
    if (!response.ok) console.error('[email] Brevo respondió', response.status, (await response.text().catch(() => '')).slice(0, 300))
    return response.ok
  } catch (error) {
    console.error('[email] No se pudo contactar con Brevo:', error instanceof Error ? error.message : error)
    return false
  }
}


// Correo de recuperación de contraseña. El enlace contiene un token aleatorio de un solo uso.
export async function sendPasswordResetEmail(to: string, name: string, resetUrl: string): Promise<boolean> {
  const clinic = Netlify.env.get('MAIL_FROM_NAME') || 'FootFisio'
  const subject = `${clinic}: recupera tu contraseña`
  const text = [`Hola ${name || 'usuario'},`, '', 'Recibimos una solicitud para cambiar la contraseña de tu cuenta de FootFisio.', '', `Abre este enlace para crear una contraseña nueva: ${resetUrl}`, '', 'El enlace vence en 15 minutos y solo puede utilizarse una vez.', 'Si no solicitaste este cambio, ignora este mensaje. Tu contraseña actual seguirá siendo válida.', '', clinic].join('\n')
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#162d20;line-height:1.6"><h2 style="color:#2d6a4f">Recupera tu contraseña</h2><p>Hola <strong>${escapeHtml(name || 'usuario')}</strong>,</p><p>Recibimos una solicitud para cambiar la contraseña de tu cuenta de FootFisio.</p><p style="margin:24px 0"><a href="${escapeHtml(resetUrl)}" style="background:#2d6a4f;color:white;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Crear nueva contraseña</a></p><p>El enlace vence en <strong>15 minutos</strong> y solo puede utilizarse una vez.</p><p style="font-size:12px;color:#6b8c78">Si no solicitaste este cambio, ignora este mensaje. Tu contraseña actual seguirá siendo válida.</p></div>`
  return sendViaBrevo(to, name, { subject, text, html })
}

export const sendAppointmentEmail = (input: AppointmentEmail) => sendViaBrevo(input.to, input.patientName, buildAppointmentEmail(input))
export const sendAppointmentStatusEmail = (input: AppointmentStatusEmail) => sendViaBrevo(input.to, input.patientName, buildAppointmentStatusEmail(input))
