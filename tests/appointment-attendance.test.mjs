import test from 'node:test'
import assert from 'node:assert/strict'
import { ClinicService } from '../server/services/clinic.service.ts'
import { ClinicController } from '../server/controllers/clinic.controller.ts'

class MemoryDao {
  constructor(rows = []) { this.rows = rows }
  async list() { return this.rows }
  async get(id) { return this.rows.find(row => row.id === id) || null }
  async update(id, fields) { const row = await this.get(id); if (row) row.fields = { ...row.fields, ...fields } }
}
const makeService = (status = 'Confirmada') => {
  const appointments = new MemoryDao([{ id: 12, fields: { Estado: status, Especialista: [{ id: 7 }] } }])
  const users = new MemoryDao([{ id: 7, fields: { Nombre: 'Dra. Elena Ruiz', Correo: 'elena@footfisio.test', Rol: 'Fisioterapeuta' } }])
  const service = new ClinicService(new MemoryDao(), appointments, users)
  return { service, appointments }
}
const therapist = { email: 'elena@footfisio.test', name: 'Dra. Elena Ruiz', role: 'therapist' }

test('registra la atención con usuario y fecha, sin sobrescribir el registro al repetir', async () => {
  const { service, appointments } = makeService('En espera')
  const first = await service.markAppointmentAttended(12, therapist)
  assert.equal(first.Estado, 'Atendida')
  assert.match(first['Registro de atención'], /Dra\. Elena Ruiz/)
  assert.match(first['Registro de atención'], /elena@footfisio\.test/)
  const audit = appointments.rows[0].fields['Registro de atención']
  const second = await service.markAppointmentAttended(12, { ...therapist, name: 'Otro usuario' })
  assert.equal(second.alreadyAttended, true)
  assert.equal(appointments.rows[0].fields['Registro de atención'], audit)
})

test('no permite marcar atendida una cita que no está confirmada ni en espera', async () => {
  const { service } = makeService('No asistió')
  await assert.rejects(() => service.markAppointmentAttended(12, therapist), /confirmada o en espera/)
})

test('el terapeuta solo puede registrar la atención de sus propias citas', async () => {
  const { service } = makeService()
  assert.equal((await service.markOwnAppointmentAttended(therapist.email, 12, therapist)).Estado, 'Atendida')
  assert.equal(await service.markOwnAppointmentAttended('otro@footfisio.test', 12, therapist), null)
})

test('la API autoriza al terapeuta en su cita y a recepción como corrección autorizada', async () => {
  const controller = new ClinicController({
    markOwnAppointmentAttended: async (email, id, user) => email === therapist.email && id === 12 ? { id, Estado: 'Atendida', actor: user.name } : null,
    markAppointmentAttended: async (id, user) => ({ id, Estado: 'Atendida', actor: user.name }),
  })
  const req = () => new Request('https://footfisio.test/api/clinic/appointments/12/attend', { method: 'POST' })
  const therapistResponse = await controller.handle(req(), therapist)
  assert.equal(therapistResponse.status, 200)
  const receptionResponse = await controller.handle(req(), { email: 'recep@test.pe', name: 'Recepción', role: 'receptionist' })
  assert.equal(receptionResponse.status, 200)
  const forbiddenResponse = await controller.handle(req(), { email: 'x@test.pe', name: 'Invitado', role: 'patient' })
  assert.equal(forbiddenResponse.status, 403)
})

test('editar otros datos de una cita propia no falla porque el formulario reenvía el mismo estado', async () => {
  const { service, appointments } = makeService('Confirmada')
  const result = await service.updateOwnAppointment(therapist.email, 12, { estado: 'Confirmada', motivo: 'Terapia física' }, therapist)
  assert.equal(result.id, 12)
  assert.equal(appointments.rows[0].fields.Estado, 'Confirmada')
  assert.equal(appointments.rows[0].fields.Motivo, 'Terapia física')
})
