const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

export default async (request: Request) => {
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

  const headers = new Headers(request.headers)
  headers.set('xc-token', token)
  headers.delete('host')
  headers.delete('content-length')
  const init: RequestInit = { method: request.method, headers, redirect: 'follow' }
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer()

  const response = await fetch(`${upstream}/${suffix}${incoming.search}`, init)
  const out = new Headers(response.headers)
  out.delete('content-encoding')
  out.delete('content-length')
  out.set('cache-control', 'no-store')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: out })
}