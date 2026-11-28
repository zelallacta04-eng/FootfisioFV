import { getSession } from '../../server/session.ts'
import { NocoDbDao } from '../../server/dao/nocodb.dao.ts'
import { ClinicalService } from '../../server/services/clinical.service.ts'
import { ClinicalController } from '../../server/controllers/clinical.controller.ts'
const json = (status:number, error:string) => new Response(JSON.stringify({error}), {status, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})
export default async (request: Request) => {
  const secret = Netlify.env.get('AUTH_SESSION_SECRET')
  if (!secret || secret.length < 32) return json(503, 'La autenticación no está configurada.')
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(request.url).origin) return json(403, 'Origen no permitido.')
  const actor = await getSession(request, secret)
  if (!actor || !['admin','therapist','receptionist'].includes(actor.role)) return json(401, 'Se requiere una sesión válida.')
  try {
    const records = Netlify.env.get('CLINICAL_RECORDS_TABLE_ID')
    const evaluations = Netlify.env.get('CLINICAL_EVALUATIONS_TABLE_ID')
    const progress = Netlify.env.get('CLINICAL_PROGRESS_TABLE_ID')
    const patients = Netlify.env.get('VITE_TABLA_PACIENTES') || 'mlqf74weyevurqj'
    if (!records || !evaluations || !progress) return json(503, 'Configura CLINICAL_RECORDS_TABLE_ID, CLINICAL_EVALUATIONS_TABLE_ID y CLINICAL_PROGRESS_TABLE_ID.')
    const service = new ClinicalService(new NocoDbDao(records), new NocoDbDao(evaluations), new NocoDbDao(progress), new NocoDbDao(patients))
    return new ClinicalController(service).handle(request, { email:String(actor.email), name:String(actor.name), role:actor.role })
  } catch (e) { return json(503, e instanceof Error ? e.message : 'No se pudo iniciar el módulo clínico.') }
}
