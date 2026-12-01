import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.Netlify = { env: { get: key => process.env[key] } }
Object.assign(process.env, {
  NOCODB_BASE_ID: 'pbase', NOCODB_API_TOKEN: 'token', VITE_TABLA_PACIENTES: 'mpac', VITE_TABLA_CITAS: 'mcit', VITE_TABLA_USUARIOS: 'musr',
  BREVO_API_KEY: 'brevo-key', MAIL_FROM_EMAIL: 'clinica@example.com', MAIL_FROM_NAME: 'FootFisio',
})
const { default: handler } = await import('../netlify/functions/public-appointments.mts')
const { buildAppointmentEmail, canSendEmail } = await import('../server/email.ts')

const created = []
let brevoCalls = []
let mailjetCalls = []
let brevoOk = true
globalThis.fetch = async (url, init = {}) => {
  url = String(url)
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  if (url.startsWith('https://api.mailjet.com')) { mailjetCalls.push({ auth: init.headers.authorization, body: JSON.parse(init.body) }); return json({ Messages: [{ Status: 'success' }] }) }
  if (url.startsWith('https://api.brevo.com')) { brevoCalls.push(JSON.parse(init.body)); return brevoOk ? json({ messageId: 'x' }, 201) : json({ message: 'bad' }, 401) }
  if (init.method === 'POST') { const body = JSON.parse(init.body); const table = url.includes('/mpac/') ? 'patients' : 'appointments'; created.push({ table, fields: body.fields }); return json({ records: [{ id: created.length + 10, fields: body.fields }] }) }
  if (url.includes('/musr/')) return json({ records: [{ id: 7, fields: { Nombre: 'Dra. Elena Ruiz', Rol: 'Fisioterapeuta', Estado: 'Activo' } }] })
  return json({ records: [] })
}

let ip = 0
const future = () => { let d = new Date(Date.now() + 3 * 86400000); while (new Date(`${d.toISOString().slice(0, 10)}T12:00:00-05:00`).getUTCDay() === 0) d = new Date(d.getTime() + 86400000); return d.toISOString().slice(0, 10) }
const send = (extra = {}) => handler(new Request('https://footfisio.test/api/public/appointments', {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}` },
  body: JSON.stringify({ name: 'Laura Sánchez', phone: '999111222', date: future(), time: '09:00', treatment: 'Valoración inicial', specialist: 'Dra. Elena Ruiz', privacyAccepted: true, ...extra }),
}))
const reset = () => { created.length = 0; brevoCalls = []; mailjetCalls = []; brevoOk = true }

test('sin correo: guarda la cita y no envía correo', async () => {
  reset()
  const response = await send()
  const body = await response.json()
  assert.equal(response.status, 201)
  assert.equal(body.emailSent, false)
  assert.equal(brevoCalls.length, 0)
  assert.equal(created.find(item => item.table === 'patients').fields.Correo, null)
})

test('con correo: guarda la cita y envía el correo', async () => {
  reset()
  const response = await send({ email: 'Laura@Example.com' })
  const body = await response.json()
  assert.equal(response.status, 201)
  assert.equal(body.emailSent, true)
  assert.equal(brevoCalls.length, 1)
  assert.equal(brevoCalls[0].to[0].email, 'laura@example.com')
  assert.equal(brevoCalls[0].sender.email, 'clinica@example.com')
  assert.ok(brevoCalls[0].htmlContent.includes('Dra. Elena Ruiz'))
})

test('si Brevo falla, la cita se guarda igual', async () => {
  reset(); brevoOk = false
  const response = await send({ email: 'otra@example.com' })
  const body = await response.json()
  assert.equal(response.status, 201)
  assert.equal(body.emailSent, false)
  assert.ok(created.some(item => item.table === 'appointments'))
})

test('correo mal escrito se rechaza', async () => {
  reset()
  const response = await send({ email: 'no-es-correo' })
  assert.equal(response.status, 400)
  assert.equal(created.length, 0)
})

test('el correo escapa HTML del nombre y no incluye el motivo clínico', () => {
  const mail = buildAppointmentEmail({ patientName: '<b>Ana</b>', start: new Date('2030-05-01T14:00:00Z'), specialist: 'Dra. Ruiz' })
  assert.ok(!mail.html.includes('<b>Ana</b>'))
  assert.ok(mail.html.includes('&lt;b&gt;Ana&lt;/b&gt;'))
  assert.ok(!/Valoración|Rehabilitación|Terapia/.test(mail.html + mail.text))
})

test('límite: un mismo destinatario no recibe dos correos seguidos', () => {
  assert.equal(canSendEmail('x@example.com', 'ip-a', 1000), true)
  assert.equal(canSendEmail('x@example.com', 'ip-b', 2000), false)
})

test('con claves de Mailjet usa Mailjet en lugar de Brevo', async () => {
  reset()
  process.env.MAILJET_API_KEY = 'mj-key'; process.env.MAILJET_SECRET_KEY = 'mj-secret'
  try {
    const response = await send({ email: 'mailjet@example.com' })
    const body = await response.json()
    assert.equal(response.status, 201)
    assert.equal(body.emailSent, true)
    assert.equal(brevoCalls.length, 0)
    assert.equal(mailjetCalls.length, 1)
    assert.equal(mailjetCalls[0].auth, `Basic ${btoa('mj-key:mj-secret')}`)
    assert.equal(mailjetCalls[0].body.Messages[0].To[0].Email, 'mailjet@example.com')
    assert.equal(mailjetCalls[0].body.Messages[0].From.Email, 'clinica@example.com')
  } finally { delete process.env.MAILJET_API_KEY; delete process.env.MAILJET_SECRET_KEY }
})
