import test from 'node:test'
import assert from 'node:assert/strict'
import { ClinicController } from '../server/controllers/clinic.controller.ts'

const service = {
  listPatients: async () => [{ id: 1, Nombres: 'Ana' }],
  createPatient: async (body) => ({ id: 2, ...body }),
  updatePatient: async (id, body) => ({ id, ...body }),
  deletePatient: async (id) => ({ id, deleted: true }),
  listAppointments: async () => [],
  createAppointment: async (body) => ({ id: 3, ...body }),
  updateAppointment: async (id, body) => ({ id, ...body }),
  deleteAppointment: async (id) => ({ id, deleted: true }),
  listSpecialists: async () => [{ id: 4, nombre: 'Fisio' }],
}
const request = (path, method = 'GET', body) => new Request(`https://footfisio.test/api/clinic/${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
const read = async response => ({ status: response.status, body: await response.json() })

test('admin puede listar pacientes', async () => {
  const controller = new ClinicController(service)
  const result = await read(await controller.handle(request('patients'), { email: 'admin@test.pe', name: 'Admin', role: 'admin' }))
  assert.equal(result.status, 200)
  assert.equal(result.body.data[0].id, 1)
})

test('fisioterapeuta puede listar pacientes (solo lectura)', async () => {
  const controller = new ClinicController(service)
  const result = await read(await controller.handle(request('patients'), { email: 'fisio@test.pe', name: 'Fisio', role: 'therapist' }))
  assert.equal(result.status, 200)
})

test('fisioterapeuta no puede crear pacientes', async () => {
  const controller = new ClinicController(service)
  const result = await read(await controller.handle(request('patients', 'POST', { nombres: 'Ana' }), { email: 'fisio@test.pe', name: 'Fisio', role: 'therapist' }))
  assert.equal(result.status, 403)
})

test('fisioterapeuta puede editar pacientes pero no eliminarlos', async () => {
  const controller = new ClinicController(service)
  const user = { email: 'fisio@test.pe', name: 'Fisio', role: 'therapist' }
  assert.equal((await read(await controller.handle(request('patients/1', 'PATCH', { telefono: '999' }), user))).status, 200)
  assert.equal((await read(await controller.handle(request('patients/1', 'DELETE'), user))).status, 403)
})

test('fisioterapeuta edita solo sus citas (otra cita responde 403) y no elimina', async () => {
  const propias = new Set([7])
  const controller = new ClinicController({ ...service, updateOwnAppointment: async (e, id, body) => propias.has(id) ? { id, ...body } : null })
  const user = { email: 'fisio@test.pe', name: 'Fisio', role: 'therapist' }
  assert.equal((await read(await controller.handle(request('appointments/7', 'PATCH', { estado: 'Confirmada' }), user))).status, 200)
  assert.equal((await read(await controller.handle(request('appointments/8', 'PATCH', { estado: 'Confirmada' }), user))).status, 403)
  assert.equal((await read(await controller.handle(request('appointments/7', 'DELETE'), user))).status, 403)
})

test('fisioterapeuta lista solo sus citas y no puede crear', async () => {
  let emailUsado = ''
  const controller = new ClinicController({ ...service, listAppointmentsForSpecialist: async (e) => { emailUsado = e; return [] } })
  const user = { email: 'fisio@test.pe', name: 'Fisio', role: 'therapist' }
  assert.equal((await read(await controller.handle(request('appointments'), user))).status, 200)
  assert.equal(emailUsado, 'fisio@test.pe')
  assert.equal((await read(await controller.handle(request('appointments', 'POST', {}), user))).status, 403)
})

test('recepcionista puede crear paciente', async () => {
  const controller = new ClinicController(service)
  const result = await read(await controller.handle(request('patients', 'POST', { nombres: 'Ana' }), { email: 'recep@test.pe', name: 'Recepción', role: 'receptionist' }))
  assert.equal(result.status, 201)
  assert.equal(result.body.data.id, 2)
})

test('ruta desconocida responde 404', async () => {
  const controller = new ClinicController(service)
  const result = await read(await controller.handle(request('inventario'), { email: 'admin@test.pe', name: 'Admin', role: 'admin' }))
  assert.equal(result.status, 404)
})
