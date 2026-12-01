import type { ClinicalActor } from '../models/clinical.ts'
import type { ClinicalService } from '../services/clinical.service.ts'
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff' } })
const id = (v?: string) => v && /^\d+$/.test(v) ? Number(v) : NaN
export class ClinicalController {
  private service: ClinicalService
  constructor(service: ClinicalService) { this.service = service }
  async handle(request: Request, actor: ClinicalActor) {
    if (actor.role === 'receptionist') return json(403, { error:'Recepción no tiene acceso a historias clínicas.' })
    const url = new URL(request.url)
    const parts = url.pathname.replace(/^\/(?:api\/clinical|\.netlify\/functions\/clinical)\/?/, '').split('/').filter(Boolean)
    const [resource, rawId] = parts; const recordId = rawId ? id(rawId) : undefined; const method = request.method.toUpperCase()
    try {
      if (resource === 'patients' && method === 'GET') return json(200, { data: await this.service.listPatients(actor) })
      if (resource === 'records') {
        if (method === 'GET' && !recordId) return json(200, { data: await this.service.listRecords(actor) })
        if (method === 'GET' && recordId) return json(200, { data: await this.service.getRecord(recordId, actor) })
        if (method === 'POST' && !recordId) return json(201, { data: await this.service.createRecord(await request.json(), actor) })
        if (method === 'DELETE' && recordId) return json(200, { data: await this.service.deleteRecord(recordId, actor) })
        if (method === 'PATCH' && recordId) return json(200, { data: await this.service.updateRecord(recordId, await request.json(), actor) })
      }
      if (resource === 'evaluations') {
        if (method === 'GET') { const rid = url.searchParams.has('historiaId') ? id(url.searchParams.get('historiaId') || '') : undefined; return json(200, { data: await this.service.listEvaluations(actor, rid) }) }
        if (method === 'POST') return json(201, { data: await this.service.createEvaluation(await request.json(), actor) })
      }
      if (resource === 'progress') {
        if (method === 'GET') { const rid = url.searchParams.has('historiaId') ? id(url.searchParams.get('historiaId') || '') : undefined; return json(200, { data: await this.service.listProgress(actor, rid) }) }
        if (method === 'POST') return json(201, { data: await this.service.createProgress(await request.json(), actor) })
      }
      return json(404, { error:'Ruta o método no encontrado.' })
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Error interno.'
      const bad = /inválid|obligatorio|debe|selecciona|no se permite|no hay campos|describe|al menos|entre/.test(message)
      return json(bad ? 400 : /no encontrada/.test(message) ? 404 : 500, { error:message })
    }
  }
}
