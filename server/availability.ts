// Reglas de horario compartidas por la solicitud pública de citas, la disponibilidad y la agenda interna.
// Todas las fechas se interpretan en hora de Lima (UTC-05:00, sin horario de verano).

type Row = { id: number; fields: Record<string, unknown> }

export const SLOT_TIMES = ['09:00', '10:30', '11:45', '14:00', '15:30', '17:00']
export const DEFAULT_DURATION_SECONDS = 3000 // 50 minutos
export const MIN_NOTICE_MS = 15 * 60 * 1000
const CLINIC_UTC_OFFSET = '-05:00'

export const slotStart = (date: string, time: string) => new Date(`${date}T${time}:00${CLINIC_UTC_OFFSET}`)

export const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00${CLINIC_UTC_OFFSET}`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

// La clínica no atiende los domingos.
export const isClosedDay = (date: string) => new Date(`${date}T12:00:00${CLINIC_UTC_OFFSET}`).getUTCDay() === 0

// La columna "Duración" se guarda en SEGUNDOS (3000 = 50 min). Devuelve milisegundos.
export const durationMs = (fields: Record<string, unknown>) => {
  const seconds = Number(fields['Duración'])
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_DURATION_SECONDS) * 1000
}

export const linkedId = (value: unknown): number => {
  const raw = Array.isArray(value) ? (value[0] as any)?.id ?? value[0] : (value as any)?.id ?? value
  return Number(raw)
}

export const overlaps = (startA: number, endA: number, startB: number, endB: number) => startA < endB && endA > startB

// ¿El especialista ya tiene una cita (no cancelada) que se cruza con [start, end)?
export function isSpecialistBusy(appointments: Row[], specialistId: number, start: number, end: number) {
  return appointments.some(row => {
    const f = row.fields
    if (String(f.Estado) === 'Cancelada') return false
    if (linkedId(f.Especialista) !== Number(specialistId)) return false
    const currentStart = new Date(String(f['Fecha y hora'] || '')).getTime()
    return Number.isFinite(currentStart) && overlaps(start, end, currentStart, currentStart + durationMs(f))
  })
}

// Limitador sencillo en memoria (mejor esfuerzo: en funciones serverless se reinicia con cada instancia).
const hits = new Map<string, number[]>()
export function allowRequest(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const recent = (hits.get(key) || []).filter(time => now - time < windowMs)
  if (recent.length >= limit) { hits.set(key, recent); return false }
  recent.push(now); hits.set(key, recent)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(time => now - time < windowMs)) hits.delete(k)
  return true
}
