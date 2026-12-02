import { NocoDbDao } from '../../server/dao/nocodb.dao.ts'

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
})

export default async (request: Request) => {
  if (request.method !== 'GET') return json(405, { error: 'Método no permitido.' })
  const tableId = Netlify.env.get('VITE_TABLA_USUARIOS') || 'msrcxg03ha26sx7'
  try {
    const users = await new NocoDbDao(tableId).list()
    const data = users.filter(row => ['Fisioterapeuta', 'therapist'].includes(String(row.fields.Rol))
      && ['Activo', 'active', true, 1].includes(row.fields.Estado as any))
      .map(row => ({ name: String(row.fields.Nombre || '').trim(), specialty: String(row.fields.Especialidad || '').trim() }))
      .filter(row => row.name)
    return json(200, { data, askDni: Netlify.env.get('VITE_PACIENTES_COLUMNA_DNI') === 'true' })
  } catch {
    return json(503, { error: 'No se pudo cargar el equipo profesional.' })
  }
}
