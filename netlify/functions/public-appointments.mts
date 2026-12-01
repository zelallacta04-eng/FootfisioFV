import { NocoDbDao } from '../../server/dao/nocodb.dao.ts'
import { canSendEmail, emailConfigured, sendAppointmentEmail } from '../../server/email.ts'
import { SLOT_TIMES, MIN_NOTICE_MS, allowRequest, isClosedDay, isSpecialistBusy, slotStart, validDate } from '../../server/availability.ts'

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
})
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 180

export default async (request: Request) => {
  if (request.method !== 'POST') return json(405, { error: 'Método no permitido.' })
  const client = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim()
  if (!allowRequest(`appointments:${client}`, 5, 15 * 60 * 1000)) return json(429, { error: 'Has enviado varias solicitudes seguidas. Espera unos minutos o llámanos.' })
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return json(403, { error: 'Origen no permitido.' })
  const length = Number(request.headers.get('content-length') || 0)
  if (length > 6000) return json(413, { error: 'Solicitud demasiado grande.' })
  let input: any
  try { input = await request.json() } catch { return json(400, { error: 'Solicitud no válida.' }) }
  // Honeypot: los bots suelen completar campos ocultos.
  if (clean(input?.website)) return json(200, { ok: true, message: 'Solicitud recibida.' })
  if (input?.privacyAccepted !== true) return json(400, { error: 'Debes aceptar el aviso de privacidad para enviar la solicitud.' })

  const name = clean(input?.name)
  const email = clean(input?.email).toLowerCase()
  const phone = clean(input?.phone)
  const date = clean(input?.date)
  const time = clean(input?.time)
  const treatment = clean(input?.treatment)
  const specialistName = clean(input?.specialist) // vacío = sin preferencia: se asigna el primero libre
  const dni = clean(input?.dni).replace(/\s/g, '')
  const dniEnabled = Netlify.env.get('VITE_PACIENTES_COLUMNA_DNI') === 'true'
  if (name.length < 3 || name.length > 120 || name.split(/\s+/).filter(Boolean).length < 2) return json(400, { error: 'Escribe tu nombre y apellidos.' })
  if (dni && !/^\d{8}$/.test(dni)) return json(400, { error: 'El DNI debe tener 8 dígitos.' })
  if (email && !emailOk(email)) return json(400, { error: 'El correo electrónico no es válido. Corrígelo o déjalo en blanco.' })
  if (!/^\+?[0-9\s()-]{7,25}$/.test(phone)) return json(400, { error: 'Introduce un teléfono válido.' })
  if (!validDate(date) || !SLOT_TIMES.includes(time)) return json(400, { error: 'La fecha u hora no son válidas.' })
  if (isClosedDay(date)) return json(400, { error: 'No atendemos los domingos. Elige otro día.' })
  if (slotStart(date, time).getTime() < Date.now() + MIN_NOTICE_MS) return json(400, { error: 'Selecciona una fecha y hora futura con al menos 30 minutos de anticipación.' })
  if (!['Valoración inicial', 'Fisioterapia general', 'Fisioterapia deportiva', 'Rehabilitación', 'Terapia manual'].includes(treatment)) return json(400, { error: 'Selecciona un tratamiento válido.' })
  if (specialistName && (specialistName.length < 3 || specialistName.length > 100)) return json(400, { error: 'Selecciona un especialista válido.' })

  const patientsId = Netlify.env.get('VITE_TABLA_PACIENTES') || 'mlqf74weyevurqj'
  const appointmentsId = Netlify.env.get('VITE_TABLA_CITAS') || 'm48u0ofafewkaep'
  const usersId = Netlify.env.get('VITE_TABLA_USUARIOS') || 'msrcxg03ha26sx7'
  try {
    const patientsDao = new NocoDbDao(patientsId)
    const appointmentsDao = new NocoDbDao(appointmentsId)
    const usersDao = new NocoDbDao(usersId)
    const [patients, appointments, users] = await Promise.all([patientsDao.list(), appointmentsDao.list(), usersDao.list()])
    const start = slotStart(date, time)
    const end = start.getTime() + 50 * 60 * 1000
    const therapists = users.filter(row => ['Fisioterapeuta', 'therapist'].includes(String(row.fields.Rol)) && ['Activo', 'active', true, 1].includes(row.fields.Estado as any))
    const pool = specialistName
      ? therapists.filter(row => String(row.fields.Nombre || '').trim().toLocaleLowerCase() === specialistName.toLocaleLowerCase())
      : therapists
    if (!pool.length) return json(400, { error: 'El especialista seleccionado no está disponible. Contacta con la clínica.' })
    const specialist = pool.find(row => !isSpecialistBusy(appointments, row.id, start.getTime(), end))
    if (!specialist) return json(409, { error: 'Ese horario ya no está disponible. Elige otra hora.' })

    const digits = (value: unknown) => String(value || '').replace(/\D/g, '')
    const sameName = (row: { fields: Record<string, unknown> }) => `${row.fields.Nombres || ''} ${row.fields.Apellidos || ''}`.trim().toLocaleLowerCase() === name.toLocaleLowerCase()
    // Con correo se busca por correo; sin correo se busca por teléfono y nombre para no duplicar pacientes.
    let patient = (dniEnabled && dni ? patients.find(row => String(row.fields.DNI || '').trim() === dni) : undefined)
      ?? (email
        ? patients.find(row => String(row.fields.Correo || '').trim().toLowerCase() === email)
        : patients.find(row => digits(row.fields['Teléfono']) === digits(phone) && sameName(row)))
    if (!patient) {
      const nameParts = name.split(/\s+/).filter(Boolean)
      const nombres = nameParts.shift() || name
      const apellidos = nameParts.join(' ') || 'Por completar en recepción'
      patient = await patientsDao.create({
        Nombres: nombres,
        Apellidos: apellidos,
        'Teléfono': phone,
        Correo: email || null,
        ...(dniEnabled && dni ? { DNI: dni } : {}),
        'Condición': treatment,
        Estado: 'Activo',
      })
    }
    const appointment = await appointmentsDao.create({
      Paciente: [{ id: patient.id }],
      Especialista: [{ id: specialist.id }],
      'Fecha y hora': start.toISOString(),
      Duración: 3000,
      Motivo: treatment,
      Estado: 'En espera',
    })
    // Correo opcional: solo se envía si la persona lo escribió y el servicio está configurado.
    let emailSent = false
    if (email && emailConfigured()) {
      if (canSendEmail(email, client)) emailSent = await sendAppointmentEmail({ to: email, patientName: name, start, specialist: String(specialist.fields.Nombre || specialistName) })
    }
    return json(201, { ok: true, appointmentId: appointment.id, status: 'En espera', emailSent, specialist: String(specialist.fields.Nombre || specialistName), date, time, message: 'Solicitud registrada. Recepción debe confirmar la cita.' })
  } catch (error) {
    return json(503, { error: 'No se pudo registrar la solicitud en este momento. Inténtalo más tarde.' })
  }
}
