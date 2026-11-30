import type { ClinicService } from '../services/clinic.service.ts'
import type { ClinicUser } from '../models/clinic.ts'

const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
const parseId = (value: string) => /^\d+$/.test(value) ? Number(value) : NaN

export class ClinicController {
  private service: ClinicService
  constructor(service: ClinicService) { this.service = service }
  async handle(request: Request, user: ClinicUser) {
    const url = new URL(request.url); const parts = url.pathname.replace(/^\/(?:api\/clinic|\.netlify\/functions\/clinic)\/?/, '').split('/').filter(Boolean)
    const resource = parts[0]; const id = parts[1] ? parseId(parts[1]) : undefined; const method = request.method.toUpperCase()
    try {
      if (method === 'OPTIONS') return response(204, {})
      if (resource === 'specialists' && method === 'GET') return response(200, { data: await this.service.listSpecialists() })
      if (resource === 'patients') {
        // El fisioterapeuta solo puede consultar (lectura) la lista de pacientes.
        if (user.role === 'therapist' && method === 'GET' && !id) return response(200, { data: await this.service.listPatients() })
        if (!['admin','receptionist'].includes(user.role)) return response(403, { error: 'Tu perfil no tiene permiso para gestionar pacientes desde este módulo.' })
        if (method === 'GET' && !id) return response(200, { data: await this.service.listPatients() })
        if (method === 'POST' && !id) return response(201, { data: await this.service.createPatient(await request.json()) })
        if (method === 'PATCH' && id) return response(200, { data: await this.service.updatePatient(id, await request.json()) })
        if (method === 'DELETE' && id) return response(200, { data: await this.service.deletePatient(id) })
      }
      if (resource === 'appointments') {
        // El fisioterapeuta solo consulta SUS citas: se vincula por el correo de su cuenta.
        if (user.role === 'therapist' && method === 'GET' && !id) return response(200, { data: await this.service.listAppointmentsForSpecialist(user.email) })
        if (!['admin','receptionist'].includes(user.role)) return response(403, { error: 'Los fisioterapeutas solo pueden consultar sus propias citas.' })
        if (method === 'GET' && !id) return response(200, { data: await this.service.listAppointments() })
        if (method === 'POST' && !id) return response(201, { data: await this.service.createAppointment(await request.json()) })
        if (method === 'PATCH' && id) return response(200, { data: await this.service.updateAppointment(id, await request.json()) })
        if (method === 'DELETE' && id) return response(200, { data: await this.service.deleteAppointment(id) })
      }
      return response(404, { error: 'Ruta o método no encontrado.' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error interno.'
      const clientError = /inválid|obligatorios|no es válido|no existe|no encontrado|no se puede eliminar|ya tiene|debe tener|selecciona|no hay campos|inexistente/i.test(message)
      return response(clientError ? 400 : 500, { error: message })
    }
  }
}
