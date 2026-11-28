import { getSession } from '../../server/session.ts'
import { NocoDbDao } from '../../server/dao/nocodb.dao.ts'
import { ClinicService } from '../../server/services/clinic.service.ts'
import { ClinicController } from '../../server/controllers/clinic.controller.ts'

const json = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

export default async (request: Request) => {
  const secret = Netlify.env.get('AUTH_SESSION_SECRET')
  if (!secret || secret.length < 32) return json(503, 'La autenticación no está configurada.')
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return json(403, 'Origen no permitido.')
  const user = await getSession(request, secret)
  if (!user || !['admin','therapist','receptionist'].includes(user.role)) return json(401, 'Se requiere una sesión válida.')
  const patientsId = Netlify.env.get('VITE_TABLA_PACIENTES') || 'mlqf74weyevurqj'
  const appointmentsId = Netlify.env.get('VITE_TABLA_CITAS') || 'm48u0ofafewkaep'
  const usersId = Netlify.env.get('VITE_TABLA_USUARIOS') || 'msrcxg03ha26sx7'
  try {
    const service = new ClinicService(new NocoDbDao(patientsId), new NocoDbDao(appointmentsId), new NocoDbDao(usersId))
    return new ClinicController(service).handle(request, { email: String(user.email), name: String(user.name), role: user.role })
  } catch (error) {
    return json(503, error instanceof Error ? error.message : 'No se pudo iniciar el servicio clínico.')
  }
}
