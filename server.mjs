// Servidor único para hospedar FootFisio fuera de Netlify (Render, Railway, VPS, etc.).
// Sirve la web compilada (dist/) y las rutas /api/* usando las mismas funciones del proyecto.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

// Las funciones originales leen las variables con Netlify.env.get(); aquí usan process.env.
globalThis.Netlify = { env: { get: (key) => process.env[key] } }

const root = fileURLToPath(new URL('./dist/', import.meta.url))
const handlers = {
  auth: (await import('./netlify/functions/auth.mts')).default,
  nocodb: (await import('./netlify/functions/nocodb.mts')).default,
  clinic: (await import('./netlify/functions/clinic.mts')).default,
  clinical: (await import('./netlify/functions/clinical.mts')).default,
  publicAppointments: (await import('./netlify/functions/public-appointments.mts')).default,
  publicSpecialists: (await import('./netlify/functions/public-specialists.mts')).default,
  publicAvailability: (await import('./netlify/functions/public-availability.mts')).default,
}

function route(pathname) {
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) return handlers.auth
  if (pathname === '/api/nocodb' || pathname.startsWith('/api/nocodb/')) return handlers.nocodb
  if (pathname === '/api/clinic' || pathname.startsWith('/api/clinic/')) return handlers.clinic
  if (pathname === '/api/clinical' || pathname.startsWith('/api/clinical/')) return handlers.clinical
  if (pathname === '/api/public/appointments') return handlers.publicAppointments
  if (pathname === '/api/public/specialists') return handlers.publicSpecialists
  if (pathname === '/api/public/availability') return handlers.publicAvailability
  return null
}

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
}

async function serveStatic(pathname, res) {
  let file = normalize(join(root, decodeURIComponent(pathname)))
  if (!file.startsWith(root)) { res.writeHead(403).end(); return }
  let info = await stat(file).catch(() => null)
  if (info?.isDirectory()) { file = join(file, 'index.html'); info = await stat(file).catch(() => null) }
  if (!info) { file = join(root, 'index.html') } // la app es de una sola página
  try {
    const body = await readFile(file)
    const immutable = file.includes(`${join(root, 'assets')}`)
    res.writeHead(200, {
      'content-type': types[extname(file)] || 'application/octet-stream',
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    })
    res.end(body)
  } catch {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' }).end('La web aún no está compilada. Ejecuta "npm run build".')
  }
}

const server = createServer(async (req, res) => {
  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim()
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim()
    const url = new URL(req.url || '/', `${proto}://${host}`)
    const handler = route(url.pathname)
    if (!handler) {
      if (url.pathname.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' }).end('{"error":"Ruta no encontrada."}'); return }
      if (!['GET', 'HEAD'].includes(req.method || 'GET')) { res.writeHead(405).end(); return }
      await serveStatic(url.pathname, res); return
    }
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value)
    const method = req.method || 'GET'
    let body
    if (!['GET', 'HEAD'].includes(method)) {
      const chunks = []; let size = 0
      for await (const chunk of req) { size += chunk.length; if (size > 5_000_000) { res.writeHead(413).end(); return } chunks.push(chunk) }
      body = Buffer.concat(chunks)
    }
    const response = await handler(new Request(url, { method, headers, body }))
    const out = {}
    response.headers.forEach((value, key) => { if (key !== 'set-cookie') out[key] = value })
    const cookies = response.headers.getSetCookie?.() || []
    if (cookies.length) out['set-cookie'] = cookies
    res.writeHead(response.status, out)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    console.error(error)
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    res.end('{"error":"Error interno del servidor."}')
  }
})

const port = Number(process.env.PORT || 3000)
server.listen(port, '0.0.0.0', () => console.log(`FootFisio escuchando en el puerto ${port}`))
