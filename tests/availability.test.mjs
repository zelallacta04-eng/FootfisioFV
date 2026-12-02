import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.Netlify = { env: { get: key => process.env[key] } }
Object.assign(process.env, { NOCODB_BASE_ID: 'pbase', NOCODB_API_TOKEN: 'token', VITE_TABLA_PACIENTES: 'mpac', VITE_TABLA_CITAS: 'mcit', VITE_TABLA_USUARIOS: 'musr' })
const { isSpecialistBusy, durationMs, isClosedDay, allowRequest } = await import('../server/availability.ts')
const { default: availability } = await import('../netlify/functions/public-availability.mts')
const { default: appointments } = await import('../netlify/functions/public-appointments.mts')

const nextWeekday = () => { let d = new Date(Date.now() + 5 * 86400000); while (isClosedDay(d.toISOString().slice(0, 10))) d = new Date(d.getTime() + 86400000); return d.toISOString().slice(0, 10) }
const day = nextWeekday()
const existing = [{ id: 1, fields: { Especialista: [{ id: 7 }], 'Fecha y hora': `${day}T14:00:00.000Z`, Duración: 3000, Estado: 'En espera' } }] // 09:00 Lima, 50 min
const created = []
globalThis.fetch = async (url, init = {}) => {
  url = String(url)
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  if (init.method === 'POST') { created.push(JSON.parse(init.body).fields); return json({ records: [{ id: 99, fields: {} }] }) }
  if (url.includes('/musr/')) return json({ records: [{ id: 7, fields: { Nombre: 'Dra. Elena Ruiz', Rol: 'Fisioterapeuta', Estado: 'Activo' } }, { id: 8, fields: { Nombre: 'Lic. Marco Paz', Rol: 'Fisioterapeuta', Estado: 'Activo' } }] })
  if (url.includes('/mcit/')) return json({ records: existing })
  return json({ records: [] })
}
let ip = 100
const post = body => appointments(new Request('https://footfisio.test/api/public/appointments', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.0.${++ip}` }, body: JSON.stringify({ name: 'Laura Sánchez', phone: '999111222', date: day, time: '09:00', treatment: 'Valoración inicial', privacyAccepted: true, ...body }) }))
const get = qs => availability(new Request(`https://footfisio.test/api/public/availability?${qs}`, { headers: { 'x-forwarded-for': `10.8.0.${++ip}` } }))

test('la duración se guarda en segundos: 3000 = 50 minutos', () => {
  assert.equal(durationMs({ Duración: 3000 }), 50 * 60 * 1000)
  assert.equal(durationMs({}), 50 * 60 * 1000)
})

test('una cita a las 09:30 se cruza con una de 09:00 (50 min)', () => {
  const nine = new Date(`${day}T09:00:00-05:00`).getTime()
  const nineThirty = nine + 30 * 60 * 1000
  assert.equal(isSpecialistBusy(existing, 7, nineThirty, nineThirty + 50 * 60 * 1000), true)
  assert.equal(isSpecialistBusy(existing, 7, nine + 50 * 60 * 1000, nine + 100 * 60 * 1000), false)
  assert.equal(isSpecialistBusy(existing, 8, nineThirty, nineThirty + 3000000), false)
})

test('disponibilidad: 09:00 ocupada para la Dra. Ruiz, libre con otro especialista y sin preferencia', async () => {
  const ruiz = await (await get(`date=${day}&specialist=${encodeURIComponent('Dra. Elena Ruiz')}`)).json()
  assert.equal(ruiz.data.find(s => s.time === '09:00').available, false)
  assert.equal(ruiz.data.find(s => s.time === '10:30').available, true)
  const any = await (await get(`date=${day}`)).json()
  assert.equal(any.data.find(s => s.time === '09:00').available, true)
})

test('los domingos la clínica está cerrada', async () => {
  let d = new Date(Date.now() + 86400000); while (!isClosedDay(d.toISOString().slice(0, 10))) d = new Date(d.getTime() + 86400000)
  const body = await (await get(`date=${d.toISOString().slice(0, 10)}`)).json()
  assert.equal(body.closed, true)
  assert.ok(body.data.every(s => !s.available))
  assert.equal((await post({ date: d.toISOString().slice(0, 10) })).status, 400)
})

test('solicitar horario ocupado devuelve 409 y sin preferencia asigna al libre', async () => {
  created.length = 0
  assert.equal((await post({ specialist: 'Dra. Elena Ruiz' })).status, 409)
  const response = await post({})
  const body = await response.json()
  assert.equal(response.status, 201)
  assert.equal(body.specialist, 'Lic. Marco Paz')
})

test('nombre sin apellido, DNI inválido y hora fuera de la lista se rechazan', async () => {
  assert.equal((await post({ name: 'Laura' })).status, 400)
  assert.equal((await post({ dni: '123' })).status, 400)
  assert.equal((await post({ time: '09:07' })).status, 400)
})

test('el DNI solo se guarda si la columna está habilitada', async () => {
  created.length = 0
  await post({ time: '15:30', name: 'Pedro Gómez', dni: '12345678' })
  assert.equal(created.find(f => f.Nombres === 'Pedro').DNI, undefined)
  process.env.VITE_PACIENTES_COLUMNA_DNI = 'true'
  try { created.length = 0; await post({ time: '17:00', name: 'Ana Torres', dni: '87654321' }); assert.equal(created.find(f => f.Nombres === 'Ana').DNI, '87654321') } finally { delete process.env.VITE_PACIENTES_COLUMNA_DNI }
})

test('limitador: bloquea tras el máximo de intentos', () => {
  for (let i = 0; i < 3; i++) assert.equal(allowRequest('k', 3, 1000), true)
  assert.equal(allowRequest('k', 3, 1000), false)
})
