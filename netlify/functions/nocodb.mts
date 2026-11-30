import { getSession } from '../../server/session.ts'

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

export default async (request: Request) => {
  const sessionSecret = Netlify.env.get('AUTH_SESSION_SECRET')
  const session = sessionSecret ? await getSession(request, sessionSecret) : null
  if (!session) return json(401, 'Se requiere una sesión válida.')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin) return json(403, 'Origen no permitido.')
  }
  const token = Netlify.env.get('NOCODB_API_TOKEN')
  if (!token) return json(503, 'Falta configurar la variable NOCODB_API_TOKEN en Netlify.')

  const upstream = (Netlify.env.get('NOCODB_UPSTREAM_URL') || 'https://app.nocodb.com').replace(/\/$/, '')
  const baseId = Netlify.env.get('NOCODB_BASE_ID')
  const incoming = new URL(request.url)
  const suffix = incoming.pathname.replace(/^\/(\.netlify\/functions\/nocodb|api\/nocodb)\/?/, '')

  const esDatos = /^api\/v3\/data\/[^/]+\/[^/]+\//.test(suffix)
  const esEsquema = request.method === 'GET' && /^api\/v3\/meta\/bases\/[^/]+\/tables\/?$/.test(suffix)
  if (suffix.includes('..') || !(esDatos || esEsquema)) return json(403, 'Ruta no permitida.')
  if (baseId && !suffix.split('/').includes(baseId)) return json(403, 'Base no permitida.')
  if (esEsquema && session.role !== 'admin') return json(403, 'Solo administración puede consultar el esquema.')
  if (esDatos) {
    const tableId = suffix.split('/')[4]
    const patientsId = Netlify.env.get('VITE_TABLA_PACIENTES') || 'mlqf74weyevurqj'
    const appointmentsId = Netlify.env.get('VITE_TABLA_CITAS') || 'm48u0ofafewkaep'
    const paymentsId = Netlify.env.get('VITE_TABLA_PAGOS') || 'msury4ogewn24hc'
    const historyId = Netlify.env.get('VITE_TABLA_HISTORIAL') || 'm1zb0g5jtutpp0z'
    const sequencesId = Netlify.env.get('VITE_TABLA_SECUENCIAS') || 'myri9vfsvrsup8n'
    const usersId = Netlify.env.get('VITE_TABLA_USUARIOS') || 'msrcxg03ha26sx7'
    const tableRoles: Record<string, string[]> = {
      [patientsId]: ['admin', 'receptionist'], [appointmentsId]: ['admin', 'receptionist'],
      [paymentsId]: ['admin', 'receptionist'], [historyId]: ['admin', 'therapist'],
      [sequencesId]: ['admin', 'therapist'], [usersId]: ['admin'],
    }
    const allowed = tableRoles[tableId]
    if (!allowed || !allowed.includes(session.role)) return json(403, 'Tu perfil no tiene permiso para acceder a esta tabla.')
      if (
  tableId === historyId &&
  session.role === 'therapist' &&
  request.method === 'DELETE'
) {
  return json(403, 'El fisioterapeuta no tiene permiso para eliminar historias clínicas.')
}
    if ([patientsId, appointmentsId].includes(tableId) && !['GET', 'HEAD'].includes(request.method)) return json(403, 'Las modificaciones de pacientes y citas deben realizarse mediante la API clínica protegida.')
    if (tableId === usersId && request.method !== 'GET' && session.role !== 'admin') return json(403, 'Solo administración puede modificar usuarios.')
  }

  const headers = new Headers(request.headers)
  headers.set('xc-token', token)
  headers.delete('host')
  headers.delete('content-length')
  headers.delete('cookie')
  const init: RequestInit = { method: request.method, headers, redirect: 'follow' }
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer()

  const response = await fetch(`${upstream}/${suffix}${incoming.search}`, init)
  const out = new Headers(response.headers)
  out.delete('content-encoding')
  out.delete('content-length')
  out.set('cache-control', 'no-store')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: out })
}
