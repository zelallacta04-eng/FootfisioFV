import { sendPasswordResetEmail } from '../../server/email.ts'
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

async function sha256(value: string) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
}
const resetRequests = new Map<string, number>()
async function nocodbConfig() {
  const apiToken = Netlify.env.get('NOCODB_API_TOKEN')
  const baseId = Netlify.env.get('NOCODB_BASE_ID')
  const usersTableId = Netlify.env.get('AUTH_USERS_TABLE_ID')
  const resetTableId = Netlify.env.get('AUTH_RESET_TABLE_ID')
  const upstream = (Netlify.env.get('NOCODB_UPSTREAM_URL') || 'https://app.nocodb.com').replace(/\/$/, '')
  return { apiToken, baseId, usersTableId, resetTableId, upstream, headers: { 'xc-token': apiToken || '', accept: 'application/json' } }
}
async function findNocoRecord(upstream: string, baseId: string, tableId: string, field: string, value: string, headers: Record<string, string>) {
  const params = new URLSearchParams({ where: `(${field},eq,${value})`, pageSize: '1' })
  const response = await fetch(`${upstream}/api/v3/data/${encodeURIComponent(baseId)}/${encodeURIComponent(tableId)}/records?${params}`, { headers })
  if (!response.ok) throw new Error(`NocoDB lookup ${response.status}`)
  const data: any = await response.json()
  return (data.records || []).find((r: any) => String(r.fields?.[field] || '') === value) || null
}

export default async (request: Request) => {
  const secret = Netlify.env.get('AUTH_SESSION_SECRET')
  const method = request.method.toUpperCase()
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/(?:\.netlify\/functions\/auth|api\/auth)\/?/, '')
  if (!secret || secret.length < 32) return json(503, { error: 'La autenticación no está configurada correctamente.' })
  if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json(403, { error: 'Origen no permitido.' })

  // Solicitud de recuperación: responde igual exista o no el correo para no revelar cuentas.
  if (path === 'forgot-password' && method === 'POST') {
    let input: any
    try { input = await request.json() } catch { return json(400, { error: 'Solicitud no válida.' }) }
    const email = String(input?.email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json(400, { error: 'Escribe un correo válido.' })
    const now = Date.now()
    if (now - (resetRequests.get(email) || 0) < 60_000) return json(200, { ok: true, message: 'Si el correo pertenece a una cuenta activa, recibirás instrucciones.' })
    resetRequests.set(email, now)
    const cfg = await nocodbConfig()
    if (!cfg.apiToken || !cfg.baseId || !cfg.usersTableId || !cfg.resetTableId) return json(503, { error: 'Falta configurar la recuperación de contraseña en el servidor.' })
    try {
      const userRecord = await findNocoRecord(cfg.upstream, cfg.baseId, cfg.usersTableId, 'Correo', email, cfg.headers)
      if (userRecord && ['Activo', 'active', true, 1].includes(userRecord.fields?.Estado)) {
        const rawToken = b64url(crypto.getRandomValues(new Uint8Array(32)))
        const tokenHash = await sha256(rawToken)
        const expires = new Date(now + 15 * 60 * 1000).toISOString()
        const created = await fetch(`${cfg.upstream}/api/v3/data/${encodeURIComponent(cfg.baseId)}/${encodeURIComponent(cfg.resetTableId)}/records`, {
          method: 'POST', headers: { ...cfg.headers, 'content-type': 'application/json' },
          body: JSON.stringify({ fields: { Correo: email, TokenHash: tokenHash, Expira: expires, Usado: false } }),
        })
        if (!created.ok) throw new Error(`No se pudo guardar token: ${created.status}`)
        const baseUrl = (Netlify.env.get('SITE_URL') || url.origin).replace(/\/$/, '')
        const sent = await sendPasswordResetEmail(email, String(userRecord.fields?.Nombre || ''), `${baseUrl}/?reset=${encodeURIComponent(rawToken)}`)
        if (!sent) console.error('[auth] No se pudo enviar el correo de recuperación. Revisa BREVO_API_KEY y MAIL_FROM_EMAIL.')
      }
      return json(200, { ok: true, message: 'Si el correo pertenece a una cuenta activa, recibirás instrucciones.' })
    } catch (error) {
      console.error('[auth] Error al solicitar recuperación:', error instanceof Error ? error.message : error)
      return json(503, { error: 'No se pudo procesar la solicitud. Inténtalo más tarde.' })
    }
  }

  // Confirma una recuperación con token aleatorio, expiración y uso único.
  if (path === 'reset-password' && method === 'POST') {
    let input: any
    try { input = await request.json() } catch { return json(400, { error: 'Solicitud no válida.' }) }
    const rawToken = String(input?.token || '')
    const password = String(input?.password || '')
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) return json(400, { error: 'El enlace de recuperación no es válido o ha vencido.' })
    if (password.length < 12 || password.length > 200) return json(400, { error: 'La contraseña debe tener entre 12 y 200 caracteres.' })
    const cfg = await nocodbConfig()
    if (!cfg.apiToken || !cfg.baseId || !cfg.usersTableId || !cfg.resetTableId) return json(503, { error: 'Falta configurar la recuperación de contraseña en el servidor.' })
    try {
      const tokenHash = await sha256(rawToken)
      const tokenRecord = await findNocoRecord(cfg.upstream, cfg.baseId, cfg.resetTableId, 'TokenHash', tokenHash, cfg.headers)
      const fields = tokenRecord?.fields || {}
      if (!tokenRecord || [true, 'true', 1, '1'].includes(fields.Usado) || !Number.isFinite(new Date(String(fields.Expira || '')).getTime()) || new Date(String(fields.Expira || '')).getTime() < Date.now()) return json(400, { error: 'El enlace de recuperación no es válido o ha vencido.' })
      const email = String(fields.Correo || '').toLowerCase()
      const userRecord = await findNocoRecord(cfg.upstream, cfg.baseId, cfg.usersTableId, 'Correo', email, cfg.headers)
      if (!userRecord || !['Activo', 'active', true, 1].includes(userRecord.fields?.Estado)) return json(400, { error: 'No se pudo recuperar esta cuenta.' })
      const userId = userRecord.id ?? userRecord.Id
      const tokenId = tokenRecord.id ?? tokenRecord.Id
      if (userId == null || tokenId == null) throw new Error('NocoDB no devolvió los identificadores de registro.')
      const updateUser = await fetch(`${cfg.upstream}/api/v3/data/${encodeURIComponent(cfg.baseId)}/${encodeURIComponent(cfg.usersTableId)}/records/${encodeURIComponent(String(userId))}`, {
        method: 'PATCH', headers: { ...cfg.headers, 'content-type': 'application/json' }, body: JSON.stringify({ fields: { PasswordHash: await hashPassword(password) } }),
      })
      if (!updateUser.ok) throw new Error(`No se pudo actualizar contraseña: ${updateUser.status}`)
      const consumeToken = await fetch(`${cfg.upstream}/api/v3/data/${encodeURIComponent(cfg.baseId)}/${encodeURIComponent(cfg.resetTableId)}/records/${encodeURIComponent(String(tokenId))}`, {
        method: 'PATCH', headers: { ...cfg.headers, 'content-type': 'application/json' }, body: JSON.stringify({ fields: { Usado: true } }),
      })
      if (!consumeToken.ok) throw new Error(`No se pudo consumir token: ${consumeToken.status}`)
      return json(200, { ok: true, message: 'Contraseña actualizada. Ya puedes iniciar sesión.' })
    } catch (error) {
      console.error('[auth] Error al cambiar contraseña:', error instanceof Error ? error.message : error)
      return json(503, { error: 'No se pudo cambiar la contraseña. Inténtalo nuevamente.' })
    }
  }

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
