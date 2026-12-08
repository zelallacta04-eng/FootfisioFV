import { NocoDbDao } from '../dao/nocodb.dao.ts'
import type { AppointmentInput, PatientInput, SpecialistInput } from '../models/clinic.ts'
import { isSpecialistBusy, isClosedDay, durationMs } from '../availability.ts'
import { sendAppointmentStatusEmail, type AppointmentStatusEmail } from '../email.ts'

const clean = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const validEmail = (v: string) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const positiveId = (v: unknown) => Number.isSafeInteger(Number(v)) && Number(v) > 0
const dateOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))

export class ClinicService {
  private patients: NocoDbDao
  private appointments: NocoDbDao
  private users: NocoDbDao
  private sendStatusEmail: (input: AppointmentStatusEmail) => Promise<boolean>
  constructor(patients: NocoDbDao, appointments: NocoDbDao, users: NocoDbDao, sendStatusEmail: (input: AppointmentStatusEmail) => Promise<boolean> = sendAppointmentStatusEmail) { this.patients = patients; this.appointments = appointments; this.users = users; this.sendStatusEmail = sendStatusEmail }
  // Avisa al paciente (si dejó correo) cuando recepción confirma o cancela su cita. Nunca lanza: la cita ya está guardada.
  private async notifyStatus(patientId: number, specialistId: number, when: unknown, status: string): Promise<boolean> {
    if (status !== 'Confirmada' && status !== 'Cancelada' && status !== 'Reprogramada') return false
    try {
      const patient = await this.patients.get(patientId)
      const to = clean(patient?.fields.Correo).toLowerCase()
      const start = new Date(String(when))
      if (!patient || !to || !validEmail(to) || Number.isNaN(start.getTime())) return false
      const specialist = await this.users.get(specialistId)
      const patientName = [clean(patient.fields.Nombres), clean(patient.fields.Apellidos)].filter(Boolean).join(' ') || 'paciente'
      return await this.sendStatusEmail({ to, patientName, start, specialist: clean(specialist?.fields.Nombre) || 'tu especialista', status })
    } catch (error) {
      console.error('[email] No se pudo avisar al paciente:', error instanceof Error ? error.message : error)
      return false
    }
  }
  async listPatients() { return (await this.patients.list()).map(r => ({ id: r.id, ...r.fields })) }
  async createPatient(input: PatientInput) {
    const nombres = clean(input.nombres), apellidos = clean(input.apellidos), correo = clean(input.correo).toLowerCase()
    if (nombres.length < 2 || nombres.length > 80 || apellidos.length < 2 || apellidos.length > 100) throw new Error('Nombres y apellidos son obligatorios y deben tener una longitud válida.')
    if (!validEmail(correo)) throw new Error('El correo electrónico no es válido.')
    if (input.fechaNacimiento && (!dateOk(input.fechaNacimiento) || new Date(input.fechaNacimiento) > new Date())) throw new Error('La fecha de nacimiento no es válida.')
    const fields = { Nombres: nombres, Apellidos: apellidos, 'Teléfono': clean(input.telefono) || null, Correo: correo || null, 'Fecha de nacimiento': input.fechaNacimiento || null, 'Condición': clean(input.condicion) || null, Estado: input.estado || 'Activo' }
    return this.patients.create(fields)
  }
  async updatePatient(id: number, input: Partial<PatientInput>) {
    if (!positiveId(id)) throw new Error('Identificador de paciente inválido.')
    if (!(await this.patients.get(id))) throw new Error('Paciente no encontrado.')
    const fields: Record<string, unknown> = {}
    if (input.nombres !== undefined) { const v = clean(input.nombres); if (v.length < 2 || v.length > 80) throw new Error('Nombres inválidos.'); fields.Nombres = v }
    if (input.apellidos !== undefined) { const v = clean(input.apellidos); if (v.length < 2 || v.length > 100) throw new Error('Apellidos inválidos.'); fields.Apellidos = v }
    if (input.correo !== undefined) { const v = clean(input.correo).toLowerCase(); if (!validEmail(v)) throw new Error('Correo inválido.'); fields.Correo = v || null }
    if (input.telefono !== undefined) fields['Teléfono'] = clean(input.telefono) || null
    if (input.condicion !== undefined) fields['Condición'] = clean(input.condicion) || null
    if (input.fechaNacimiento !== undefined) { if (input.fechaNacimiento && (!dateOk(input.fechaNacimiento) || new Date(input.fechaNacimiento) > new Date())) throw new Error('Fecha de nacimiento inválida.'); fields['Fecha de nacimiento'] = input.fechaNacimiento || null }
    if (input.estado !== undefined) { if (!['Activo', 'Inactivo'].includes(input.estado)) throw new Error('Estado inválido.'); fields.Estado = input.estado }
    if (!Object.keys(fields).length) throw new Error('No hay campos válidos para actualizar.')
    await this.patients.update(id, fields); return { id, ...fields }
  }
  async deletePatient(id: number) {
    if (!positiveId(id)) throw new Error('Identificador inválido.')
    const linked = (await this.appointments.list()).some(r => Number((r.fields.Paciente as any)?.[0]?.id ?? r.fields.Paciente) === id && !['Cancelada'].includes(String(r.fields.Estado)))
    if (linked) throw new Error('No se puede eliminar: el paciente tiene citas asociadas. Desactívalo en su lugar.')
    if (!(await this.patients.get(id))) throw new Error('Paciente no encontrado.')
    await this.patients.delete(id); return { id, deleted: true }
  }
  // Solicitudes "En espera" que nadie respondió y cuya hora ya terminó: se cancelan solas.
  // Se escribe directo en la tabla (sin notifyStatus) para NO enviar correo al paciente por una cita que ya pasó.
  async closeExpiredRequests(now: Date = new Date()) {
    const rows = await this.appointments.list()
    let closed = 0
    for (const row of rows) {
      if (String(row.fields.Estado) !== 'En espera') continue
      const start = new Date(String(row.fields['Fecha y hora']))
      if (Number.isNaN(start.getTime())) continue
      const seconds = Number(row.fields.Duración) > 0 ? Number(row.fields.Duración) : 3600
      if (start.getTime() + seconds * 1000 > now.getTime()) continue
      await this.appointments.update(row.id, { Estado: 'Cancelada' })
      closed++
    }
    return { closed }
  }
  async listAppointments() { return (await this.appointments.list()).map(r => ({ id: r.id, ...r.fields })) }
    async listAppointmentsForSpecialist(email: string) {
    const mail = clean(email).toLowerCase()
    const me = mail ? (await this.users.list()).find(r => String(r.fields.Correo || '').trim().toLowerCase() === mail) : undefined
    if (!me) return []
    // NocoDB puede devolver el vínculo como lista [{id}], como objeto {id} o como número.
    const linkId = (v: any) => { const o = Array.isArray(v) ? v[0] : v; return Number(o && typeof o === 'object' ? (o.id ?? o.Id) : o) }
    return (await this.appointments.list())
      .filter(r => linkId(r.fields.Especialista) === Number(me.id))
      .map(r => ({ id: r.id, ...r.fields }))
  }
  // Registrar una atención deja constancia de quién la confirmó y cuándo.
  // El campo 'Registro de atención' debe existir en la tabla Citas de NocoDB.
  async markAppointmentAttended(id: number, actor: { name: string; email: string; role: string }) {
    if (!positiveId(id)) throw new Error('Identificador de cita inválido.')
    const current = await this.appointments.get(id)
    if (!current) throw new Error('Cita no encontrada.')
    const status = String(current.fields.Estado || '')
    if (status === 'Atendida' || status === 'Completada') return { id, ...current.fields, alreadyAttended: true }
    if (!['Confirmada', 'En espera'].includes(status)) throw new Error('Solo se puede registrar como atendida una cita confirmada o en espera.')
    const attendedAt = new Date().toISOString()
    const actorName = clean(actor.name) || clean(actor.email) || 'Usuario autorizado'
    const audit = `${actorName} (${clean(actor.role)}) · ${clean(actor.email)} · ${attendedAt}`
    await this.appointments.update(id, { Estado: 'Atendida', 'Registro de atención': audit })
    return { id, Estado: 'Atendida', 'Registro de atención': audit, alreadyAttended: false }
  }
  async markOwnAppointmentAttended(email: string, id: number, actor: { name: string; email: string; role: string }) {
    if (!positiveId(id)) throw new Error('Identificador de cita inválido.')
    const own = (await this.listAppointmentsForSpecialist(email)).some(r => Number(r.id) === id)
    if (!own) return null
    return this.markAppointmentAttended(id, actor)
  }
  // El terapeuta solo edita sus citas y nunca puede cambiar el paciente ni el especialista.
  async updateOwnAppointment(email: string, id: number, input: Partial<AppointmentInput>, actor?: { name: string; email: string; role: string }) {
    if (!positiveId(id)) throw new Error('Identificador de cita inválido.')
    const own = (await this.listAppointmentsForSpecialist(email)).some(r => Number(r.id) === id)
    if (!own) return null
    const current = await this.appointments.get(id)
    if (!current) return null
    // El formulario envía el estado actual incluso al editar otros datos.
    // Solo debe bloquearse un cambio real de estado.
    if (input.estado === 'Atendida' || input.estado === 'Completada') {
      return this.markAppointmentAttended(id, actor || { name: email, email, role: 'therapist' })
    }
    const requestedStatus = input.estado
    const currentStatus = String(current.fields.Estado || '')
    const { pacienteId: _p, especialistaId: _e, ...allowed } = input
    if (requestedStatus === currentStatus) delete (allowed as any).estado
    else if (requestedStatus !== undefined) throw new Error('El terapeuta no puede cambiar directamente el estado de la cita.')
    return this.updateAppointment(id, allowed)
  }
  async createAppointment(input: AppointmentInput) {
    if (!positiveId(input.pacienteId) || !positiveId(input.especialistaId)) throw new Error('Selecciona un paciente y un especialista válidos.')
    if (!(await this.patients.get(input.pacienteId))) throw new Error('El paciente seleccionado no existe.')
    const specialist = await this.users.get(input.especialistaId)
    if (!specialist || !['Fisioterapeuta', 'therapist'].includes(String(specialist.fields.Rol))) throw new Error('El especialista seleccionado no existe o no es fisioterapeuta.')
    const date = new Date(input.fechaHora)
    if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() - 60000) throw new Error('La fecha y hora de la cita no son válidas.')
    if (!Number.isInteger(input.duracionMinutos) || input.duracionMinutos < 15 || input.duracionMinutos > 240) throw new Error('La duración debe estar entre 15 y 240 minutos.')
    const motivo = clean(input.motivo); if (motivo.length < 3 || motivo.length > 300) throw new Error('El motivo debe tener entre 3 y 300 caracteres.')
    const end = date.getTime() + input.duracionMinutos * 60000
    const existing = await this.appointments.list()
    const conflict = isSpecialistBusy(existing, input.especialistaId, date.getTime(), end)
    if (conflict) throw new Error('El especialista ya tiene una cita en ese horario.')
    const estado = input.estado || 'Pendiente'
    const created = await this.appointments.create({ Paciente: [{ id: input.pacienteId }], Especialista: [{ id: input.especialistaId }], 'Fecha y hora': date.toISOString(), Duración: input.duracionMinutos * 60, Motivo: motivo, Estado: estado })
    const emailSent = await this.notifyStatus(input.pacienteId, input.especialistaId, date.toISOString(), estado)
    return { ...(created as object), emailSent }
  }
  async updateAppointment(id: number, input: Partial<AppointmentInput>) {
    if (!positiveId(id)) throw new Error('Identificador de cita inválido.')
    if (!(await this.appointments.get(id))) throw new Error('Cita no encontrada.')
    const current = (await this.appointments.get(id))!.fields; const fields: Record<string, unknown> = {}
    const previousStatus = current.Estado; const previousWhen = current['Fecha y hora']
    if (String(previousStatus) === 'Atendida' || String(previousStatus) === 'Completada') {
      if (input.estado !== undefined && !['Atendida', 'Completada'].includes(input.estado)) throw new Error('Una cita atendida no puede volver a un estado anterior. Solicita una corrección al administrador.')
    }
    const patientId = input.pacienteId ?? Number((current.Paciente as any)?.[0]?.id ?? current.Paciente)
    const specialistId = input.especialistaId ?? Number((current.Especialista as any)?.[0]?.id ?? current.Especialista)
    if (input.pacienteId !== undefined) { if (!(await this.patients.get(patientId))) throw new Error('Paciente inexistente.'); fields.Paciente = [{ id: patientId }] }
    if (input.especialistaId !== undefined) { const u = await this.users.get(specialistId); if (!u || !['Fisioterapeuta','therapist'].includes(String(u.fields.Rol))) throw new Error('Especialista inválido.'); fields.Especialista = [{ id: specialistId }] }
    if (input.fechaHora !== undefined) { const d = new Date(input.fechaHora); if (Number.isNaN(d.getTime())) throw new Error('Fecha inválida.'); fields['Fecha y hora'] = d.toISOString() }
    if (input.duracionMinutos !== undefined) { if (!Number.isInteger(input.duracionMinutos) || input.duracionMinutos < 15 || input.duracionMinutos > 240) throw new Error('Duración inválida.'); fields.Duración = input.duracionMinutos * 60 }
    if (input.motivo !== undefined) { const v = clean(input.motivo); if (v.length < 3 || v.length > 300) throw new Error('Motivo inválido.'); fields.Motivo = v }
    if (input.estado !== undefined) { if (!['Pendiente','Confirmada','Cancelada','Completada','En espera','Programada','No asistió','Reprogramada'].includes(input.estado)) throw new Error('Estado inválido.'); fields.Estado = input.estado }
    if (!Object.keys(fields).length) throw new Error('No hay campos para actualizar.')
    // Reprogramación: la fecha/hora realmente cambia (se compara el instante, no el texto).
    const newWhen = fields['Fecha y hora'] !== undefined ? new Date(String(fields['Fecha y hora'])).getTime() : NaN
    const oldWhen = new Date(String(previousWhen)).getTime()
    const rescheduled = Number.isFinite(newWhen) && newWhen !== oldWhen
    const finalStatus = String(fields.Estado ?? previousStatus)
    const scheduleChanged = rescheduled || fields.Especialista !== undefined || fields.Duración !== undefined
    if (finalStatus !== 'Cancelada' && scheduleChanged) {
      if (rescheduled) {
        if (newWhen < Date.now() - 60000) throw new Error('La nueva fecha y hora no son válidas: ya pasaron.')
        const limaDate = new Date(newWhen - 5 * 3600 * 1000).toISOString().slice(0, 10)
        if (isClosedDay(limaDate)) throw new Error('La clínica no atiende los domingos. Elige otra fecha.')
      }
      const start = Number.isFinite(newWhen) ? newWhen : oldWhen
      const duration = fields.Duración !== undefined ? Number(fields.Duración) * 1000 : durationMs(current)
      const others = (await this.appointments.list()).filter(r => r.id !== id)
      if (Number.isFinite(start) && isSpecialistBusy(others, specialistId, start, start + duration)) throw new Error('El especialista ya tiene una cita en ese horario.')
    }
    await this.appointments.update(id, fields)
    // Solo en el cambio real de estado u horario: guardar de nuevo una cita sin cambios no reenvía el correo.
    const changed = fields.Estado !== undefined && fields.Estado !== previousStatus
    const emailSent = changed
      ? await this.notifyStatus(patientId, specialistId, fields['Fecha y hora'] ?? previousWhen, String(fields.Estado))
      : rescheduled && finalStatus !== 'Cancelada'
        ? await this.notifyStatus(patientId, specialistId, fields['Fecha y hora'], 'Reprogramada')
        : false
    return { id, ...fields, emailSent }
  }
  async deleteAppointment(id: number) { if (!positiveId(id)) throw new Error('Identificador inválido.'); if (!(await this.appointments.get(id))) throw new Error('Cita no encontrada.'); await this.appointments.delete(id); return { id, deleted: true } }
  async listSpecialists() { return (await this.users.list()).filter(r => ['Fisioterapeuta','therapist'].includes(String(r.fields.Rol)) && ['Activo','active',true,1].includes(r.fields.Estado as any)).map(r => ({ id: r.id, nombre: r.fields.Nombre, correo: r.fields.Correo, especialidad: r.fields.Especialidad, estado: r.fields.Estado })) }
}
