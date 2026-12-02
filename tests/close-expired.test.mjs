import test from 'node:test'
import assert from 'node:assert/strict'
import { ClinicController } from '../server/controllers/clinic.controller.ts'

globalThis.Netlify = { env: { get: key => process.env[key] } }
Object.assign(process.env, { BREVO_API_KEY: 'brevo-key', MAIL_FROM_EMAIL: 'clinica@example.com', MAIL_FROM_NAME: 'FootFisio' })
const { ClinicService } = await import('../server/services/clinic.service.ts')

const dao = rows => ({
  get: async id => rows.find(r => r.id === id) ?? null,
  list: async () => rows,
  update: async (id, fields) => { Object.assign(rows.find(r => r.id === id).fields, fields) },
  create: async fields => { const row = { id: rows.length + 100, fields }; rows.push(row); return row },
})
const cita = (id, estado, iso, duracion = 3000) => ({ id, fields: { Paciente: [{ id: 1 }], Especialista: [{ id: 7 }], 'Fecha y hora': iso, Duración: duracion, Estado: estado, Motivo: 'Dolor' } })
const setup = rows => {
  const sent = []
  const patients = [{ id: 1, fields: { Nombres: 'Laura', Apellidos: 'Sánchez', Correo: 'laura@example.com' } }]
  const users = [{ id: 7, fields: { Nombre: 'Dra. Elena Ruiz', Rol: 'Fisioterapeuta', Estado: 'Activo' } }]
  return { service: new ClinicService(dao(patients), dao(rows), dao(users), async mail => { sent.push(mail); return true }), sent }
}
const AHORA = new Date('2026-12-01T20:00:00.000Z') // 15:00 en Lima

test('cancela solicitudes en espera cuya hora ya terminó, sin enviar correo', async () => {
  const rows = [
    cita(1, 'En espera', '2026-12-01T14:00:00.000Z'),   // 09:00 Lima, terminó
    cita(2, 'En espera', '2026-11-20T15:00:00.000Z'),   // semanas atrás
    cita(3, 'En espera', '2026-12-01T20:30:00.000Z'),   // 15:30 Lima, aún no empieza
    cita(4, 'En espera', '2026-12-01T19:30:00.000Z'),   // 14:30 Lima, aún en curso (termina 15:20)
    cita(5, 'Confirmada', '2026-12-01T14:00:00.000Z'),  // confirmada: NO se toca
    cita(6, 'Atendida', '2026-11-20T15:00:00.000Z'),
  ]
  const { service, sent } = setup(rows)
  const result = await service.closeExpiredRequests(AHORA)
  assert.equal(result.closed, 2)
  assert.deepEqual(rows.map(r => r.fields.Estado), ['Cancelada', 'Cancelada', 'En espera', 'En espera', 'Confirmada', 'Atendida'])
  assert.equal(sent.length, 0)
})

test('es idempotente: una segunda pasada no cambia nada', async () => {
  const rows = [cita(1, 'En espera', '2026-11-20T15:00:00.000Z')]
  const { service } = setup(rows)
  assert.equal((await service.closeExpiredRequests(AHORA)).closed, 1)
  assert.equal((await service.closeExpiredRequests(AHORA)).closed, 0)
})

test('sin duración guardada asume 60 minutos', async () => {
  const rows = [cita(1, 'En espera', '2026-12-01T19:30:00.000Z', 0)]  // 14:30 Lima + 60 = 15:30 > 15:00
  const { service } = setup(rows)
  assert.equal((await service.closeExpiredRequests(AHORA)).closed, 0)
})

test('"No asistió" es un estado válido y no envía correo', async () => {
  const rows = [cita(1, 'Confirmada', '2026-11-20T15:00:00.000Z')]
  const { service, sent } = setup(rows)
  await service.updateAppointment(1, { estado: 'No asistió' })
  assert.equal(rows[0].fields.Estado, 'No asistió')
  assert.equal(sent.length, 0)
  await assert.rejects(() => service.updateAppointment(1, { estado: 'Inventado' }), /Estado inválido/)
})

test('solo admin y recepción pueden disparar el cierre automático', async () => {
  let llamadas = 0
  const controller = new ClinicController({ closeExpiredRequests: async () => { llamadas++; return { closed: 3 } } })
  const req = () => new Request('https://footfisio.test/api/clinic/appointments/close-expired', { method: 'POST' })
  const leer = async r => ({ status: r.status, body: await r.json() })
  const rec = await leer(await controller.handle(req(), { email: 'r@test.pe', name: 'R', role: 'receptionist' }))
  assert.equal(rec.status, 200); assert.equal(rec.body.data.closed, 3)
  const adm = await leer(await controller.handle(req(), { email: 'a@test.pe', name: 'A', role: 'admin' }))
  assert.equal(adm.status, 200)
  const ter = await leer(await controller.handle(req(), { email: 't@test.pe', name: 'T', role: 'therapist' }))
  assert.equal(ter.status, 403)
  assert.equal(llamadas, 2)
})
