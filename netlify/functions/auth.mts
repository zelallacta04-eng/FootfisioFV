const json = (status: number, body: Record<string, unknown>, headers = new Headers()) => {
  headers.set('content-type', 'application/json; charset=utf-8')
  headers.set('cache-control', 'no-store')
  headers.set('x-content-type-options', 'nosniff')
  return new Response(JSON.stringify(body), { status, headers })
}

const encoder = new TextEncoder()
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
const fromB64url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const cookieName = 'footfisio_session'
const equalBytes = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]; return diff === 0 }
const secureCookie = (value: string, maxAge: number) => `${cookieName}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`

async function hmac(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}
async function issueSession(user: { email: string; name: string; role: string }, secret: string) {
  const payload = b64url(encoder.encode(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60 })))
  const signature = b64url(await hmac(payload, secret))
  return `${payload}.${signature}`
}
async function readSession(token: string, secret: string) {
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra) return null
  const expected = await hmac(payload, secret)
  const actual = fromB64url(signature)
  if (!equalBytes(actual, expected)) return null
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)))
    if (!data.exp || data.exp < Date.now() / 1000 || !['admin', 'therapist', 'receptionist'].includes(data.role)) return null
    return { email: String(data.email), name: String(data.name), role: data.role as string }
  } catch { return null }
}
async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, key, 256))
  return `pbkdf2$310000$${b64url(salt)}$${b64url(bits)}`
}
async function verifyPassword(password: string, stored: string) {
  try {
    const [scheme, iterationsRaw, salt, expectedRaw] = stored.split('$')
    const iterations = Number(iterationsRaw)
    if (scheme !== 'pbkdf2' || !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000 || !salt || !expectedRaw) return false
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64url(salt), iterations }, key, 256))
    return equalBytes(bits, fromB64url(expectedRaw))
  } catch { return false }
}

export default async (request: Request) => {
  const secret = Netlify.env.get('AUTH_SESSION_SECRET')
  const method = request.method.toUpperCase()
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/(?:\.netlify\/functions\/auth|api\/auth)\/?/, '')
  if (!secret || secret.length < 32) return json(503, { error: 'La autenticación no está configurada correctamente.' })
  if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json(403, { error: 'Origen no permitido.' })

  if (path === 'logout' && method === 'POST') {
    const headers = new Headers(); headers.append('set-cookie', secureCookie('', 0))
    return json(200, { ok: true }, headers)
  }

  const cookie = request.headers.get('cookie') || ''
  const token = cookie.split(';').map(x => x.trim()).find(x => x.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1)
  if (path === 'me' && method === 'GET') {
    const user = token ? await readSession(token, secret) : null
    return user ? json(200, { user }) : json(401, { error: 'Sesión no válida.' })
  }

  if (path === 'users' && method === 'POST') {
    const sessionUser = token ? await readSession(token, secret) : null
    if (!sessionUser) return json(401, { error: 'Inicia sesión para continuar.' })
    if (sessionUser.role !== 'admin') return json(403, { error: 'Solo un administrador puede crear cuentas.' })
    let input: any
    try { input = await request.json() } catch { return json(400, { error: 'Solicitud no válida.' }) }
    const email = String(input?.email || '').trim().toLowerCase()
    const name = String(input?.name || '').trim()
    const password = String(input?.password || '')
    const role = String(input?.role || '')
    const status = String(input?.status || 'Activo')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || name.length > 120 || password.length < 12 || password.length > 200 || !['admin', 'therapist', 'receptionist'].includes(role) || !['Activo', 'Inactivo'].includes(status)) {
      return json(400, { error: 'Verifica nombre, correo, rol y contraseña (mínimo 12 caracteres).' })
    }
    const apiToken = Netlify.env.get('NOCODB_API_TOKEN')
    const baseId = Netlify.env.get('NOCODB_BASE_ID')
    const tableId = Netlify.env.get('AUTH_USERS_TABLE_ID')
    if (!apiToken || !baseId || !tableId) return json(503, { error: 'Falta configurar UsuariosAuth en el servidor.' })
    const upstream = (Netlify.env.get('NOCODB_UPSTREAM_URL') || 'https://app.nocodb.com').replace(/\/$/, '')
    const headers = { 'xc-token': apiToken, accept: 'application/json' }
    const params = new URLSearchParams({ where: `(Correo,eq,${email})`, pageSize: '1' })
    const existingResponse = await fetch(`${upstream}/api/v3/data/${encodeURIComponent(baseId)}/${encodeURIComponent(tableId)}/records?${params.toString()}`, { headers })
    if (!existingResponse.ok) return json(502, { error: 'No se pudo comprobar si el correo ya existe.' })
    const existingData: any = await existingResponse.json()
    if ((existingData.records || []).some((r: any) => String(r.fields?.Correo || '').toLowerCase() === email)) return json(409, { error: 'Ya existe una cuenta con ese correo.' })
    const roles: Record<string, string> = { admin: 'Administrador', therapist: 'Fisioterapeuta', receptionist: 'Recepcionista' }
    const payload = { fields: { Correo: email, Nombre: name, Rol: roles[role], Estado: status, PasswordHash: await hashPassword(password) } }
    const created = await fetch(`${upstream}/api/v3/data/${encodeURIComponent(baseId)}/${encodeURIComponent(tableId)}/records`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(payload) })
    if (!created.ok) return json(502, { error: 'NocoDB no pudo crear la cuenta. Revisa los nombres y permisos de las columnas.' })
    return json(201, { ok: true, user: { email, name, role } })
  }

  if (path !== 'login' || method !== 'POST') return json(404, { error: 'Ruta no encontrada.' })
  if (Number(request.headers.get('content-length') || 0) > 4096) return json(413, { error: 'Solicitud demasiado grande.' })
  let input: any
  try { input = await request.json() } catch { return json(400, { error: 'Solicitud no válida.' }) }
  const email = String(input?.email || '').trim().toLowerCase()
  const password = String(input?.password || '')
  const requestedRole = String(input?.role || '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 200 || !['admin', 'therapist', 'receptionist'].includes(requestedRole)) return json(400, { error: 'Revisa el correo, la contraseña y el tipo de acceso.' })

  const apiToken = Netlify.env.get('NOCODB_API_TOKEN')
  const baseId = Netlify.env.get('NOCODB_BASE_ID')
  const tableId = Netlify.env.get('AUTH_USERS_TABLE_ID')
  if (!apiToken || !baseId || !tableId) return json(503, { error: 'Falta configurar el servicio de usuarios en el servidor.' })
  const upstream = (Netlify.env.get('NOCODB_UPSTREAM_URL') || 'https://app.nocodb.com').replace(/\/$/, '')
  const params = new URLSearchParams({ where: `(Correo,eq,${email})`, pageSize: '1' })
  let response: Response
  try {
    response = await fetch(`${upstream}/api/v3/data/${encodeURIComponent(baseId)}/${encodeURIComponent(tableId)}/records?${params.toString()}`, { headers: { 'xc-token': apiToken, accept: 'application/json' } })
  } catch (error) {
    console.error('[auth] No se pudo conectar con NocoDB:', error instanceof Error ? error.message : error, '| upstream:', upstream)
    return json(502, { error: 'No se pudo validar el usuario en el servicio de datos.', motivo: 'sin-conexion' })
  }
  if (!response.ok) {
    const detalle = (await response.text().catch(() => '')).slice(0, 300)
    console.error('[auth] NocoDB respondió', response.status, '| base:', baseId, '| tabla:', tableId, '|', detalle)
    return json(502, { error: 'No se pudo validar el usuario en el servicio de datos.', motivo: `nocodb-${response.status}` })
  }
  const data: any = await response.json()
  const record = (data.records || []).find((r: any) => String(r.fields?.Correo || '').toLowerCase() === email)
  const fields = record?.fields || {}
  const roles: Record<string, string> = { Administrador: 'admin', admin: 'admin', Fisioterapeuta: 'therapist', therapist: 'therapist', Recepcionista: 'receptionist', receptionist: 'receptionist' }
  const role = roles[String(fields.Rol || '')]
  const active = ['Activo', 'active', true, 1].includes(fields.Estado)
  if (!record || !active || !role || role !== requestedRole || typeof fields.PasswordHash !== 'string' || !(await verifyPassword(password, fields.PasswordHash))) {
    return json(401, { error: 'Correo o contraseña incorrectos, o cuenta sin permisos para este acceso.' })
  }

  const user = { email, name: String(fields.Nombre || ''), role }
  const session = await issueSession(user, secret)
  const headers = new Headers(); headers.append('set-cookie', secureCookie(session, 8 * 60 * 60))
  return json(200, { user }, headers)
}
