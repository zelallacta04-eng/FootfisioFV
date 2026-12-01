import { NocoDbDao } from '../../server/dao/nocodb.dao.ts'
import { SLOT_TIMES, MIN_NOTICE_MS, isClosedDay, isSpecialistBusy, slotStart, validDate, allowRequest } from '../../server/availability.ts'

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
})

// GET /api/public/availability?date=YYYY-MM-DD&specialist=Nombre (specialist es opcional)
// Devuelve solo qué horas están libres; nunca datos de pacientes.
export default async (request: Request) => {
  if (request.method !== 'GET') return json(405, { error: 'Método no permitido.' })
  const client = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim()
  if (!allowRequest(`availability:${client}`, 60, 10 * 60 * 1000)) return json(429, { error: 'Demasiadas consultas. Espera unos minutos.' })
  const url = new URL(request.url)
  const date = (url.searchParams.get('date') || '').trim()
  const specialistName = (url.searchParams.get('specialist') || '').trim()
  if (!validDate(date)) return json(400, { error: 'La fecha no es válida.' })
  if (isClosedDay(date)) return json(200, { closed: true, data: SLOT_TIMES.map(time => ({ time, available: false })) })

  const appointmentsId = Netlify.env.get('VITE_TABLA_CITAS') || 'm48u0ofafewkaep'
  const usersId = Netlify.env.get('VITE_TABLA_USUARIOS') || 'msrcxg03ha26sx7'
  try {
    const [appointments, users] = await Promise.all([new NocoDbDao(appointmentsId).list(), new NocoDbDao(usersId).list()])
    let therapists = users.filter(row => ['Fisioterapeuta', 'therapist'].includes(String(row.fields.Rol)) && ['Activo', 'active', true, 1].includes(row.fields.Estado as any))
    if (specialistName) {
      therapists = therapists.filter(row => String(row.fields.Nombre || '').trim().toLocaleLowerCase() === specialistName.toLocaleLowerCase())
      if (!therapists.length) return json(400, { error: 'El especialista seleccionado no está disponible.' })
    }
    const earliest = Date.now() + MIN_NOTICE_MS
    const data = SLOT_TIMES.map(time => {
      const start = slotStart(date, time).getTime()
      const end = start + 50 * 60 * 1000
      const available = start >= earliest && therapists.some(t => !isSpecialistBusy(appointments, t.id, start, end))
      return { time, available }
    })
    return json(200, { closed: false, data })
  } catch {
    return json(503, { error: 'No se pudo consultar la disponibilidad.' })
  }
}
