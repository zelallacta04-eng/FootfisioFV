import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.Netlify = { env: { get: key => process.env[key] } }
Object.assign(process.env, { BREVO_API_KEY: 'brevo-key', MAIL_FROM_EMAIL: 'clinica@example.com', MAIL_FROM_NAME: 'FootFisio' })
const { ClinicService } = await import('../server/services/clinic.service.ts')
const { buildAppointmentStatusEmail } = await import('../server/email.ts')

// DAO falso en memoria
const dao = rows => ({
  get: async id => rows.find(r => r.id === id) ?? null,
  list: async () => rows,
  update: async (id, fields) => { Object.assign(rows.find(r => r.id === id).fields, fields) },
  create: async fields => { const row = { id: rows.length + 100, fields }; rows.push(row); return row },
})
const setup = ({ patientEmail = 'Laura@Example.com', estado = 'En espera' } = {}) => {
  const patients = [{ id: 1, fields: { Nombres: 'Laura', Apellidos: 'Sánchez', Correo: patientEmail } }]
  const users = [{ id: 7, fields: { Nombre: 'Dra. Elena Ruiz', Rol: 'Fisioterapeuta', Estado: 'Activo' } }]
  const appts = [{ id: 5, fields: { Paciente: [{ id: 1 }], Especialista: [{ id: 7 }], 'Fecha y hora': '2030-05-01T14:00:00.000Z', Estado: estado, Motivo: 'Dolor de espalda' } }]
  const sent = []
  const service = new ClinicService(dao(patients), dao(appts), dao(users), async mail => { sent.push(mail); return true })
  return { service, sent, appts }
}

test('al confirmar una solicitud se avisa al paciente', async () => {
  const { service, sent } = setup()
  const result = await service.updateAppointment(5, { estado: 'Confirmada' })
  assert.equal(result.emailSent, true)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'laura@example.com')
  assert.equal(sent[0].status, 'Confirmada')
  assert.equal(sent[0].specialist, 'Dra. Elena Ruiz')
  assert.equal(sent[0].patientName, 'Laura Sánchez')
})

test('al cancelar se avisa; guardar otra vez con el mismo estado no reenvía', async () => {
  const { service, sent } = setup({ estado: 'Confirmada' })
  await service.updateAppointment(5, { estado: 'Cancelada' })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].status, 'Cancelada')
  const again = await service.updateAppointment(5, { estado: 'Cancelada' })
  assert.equal(again.emailSent, false)
  assert.equal(sent.length, 1)
})

test('otros cambios (completada, reprogramar sin cambiar estado) no envían correo', async () => {
  const { service, sent } = setup({ estado: 'Confirmada' })
  await service.updateAppointment(5, { estado: 'Completada' })
  await service.updateAppointment(5, { duracionMinutos: 30 })
  assert.equal(sent.length, 0)
})

test('paciente sin correo: la cita se actualiza y no hay envío', async () => {
  const { service, sent, appts } = setup({ patientEmail: '' })
  const result = await service.updateAppointment(5, { estado: 'Confirmada' })
  assert.equal(result.emailSent, false)
  assert.equal(sent.length, 0)
  assert.equal(appts[0].fields.Estado, 'Confirmada')
})

test('si el envío falla, la cita queda actualizada igual', async () => {
  const patients = [{ id: 1, fields: { Nombres: 'Ana', Apellidos: 'Gil', Correo: 'ana@example.com' } }]
  const users = [{ id: 7, fields: { Nombre: 'Dra. Ruiz', Rol: 'Fisioterapeuta' } }]
  const appts = [{ id: 5, fields: { Paciente: [{ id: 1 }], Especialista: [{ id: 7 }], 'Fecha y hora': '2030-05-01T14:00:00.000Z', Estado: 'En espera' } }]
  const service = new ClinicService(dao(patients), dao(appts), dao(users), async () => { throw new Error('boom') })
  const result = await service.updateAppointment(5, { estado: 'Confirmada' })
  assert.equal(result.emailSent, false)
  assert.equal(appts[0].fields.Estado, 'Confirmada')
})

test('el correo de estado escapa HTML y no incluye el motivo clínico', () => {
  for (const status of ['Confirmada', 'Cancelada']) {
    const mail = buildAppointmentStatusEmail({ patientName: '<b>Ana</b>', start: new Date('2030-05-01T14:00:00Z'), specialist: 'Dra. Ruiz', status })
    assert.ok(!mail.html.includes('<b>Ana</b>'))
    assert.ok(mail.subject.includes(status === 'Confirmada' ? 'confirmada' : 'cancelada'))
    assert.ok(!/espalda|Valoración|Rehabilitación/i.test(mail.html + mail.text))
  }
})
