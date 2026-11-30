import type { NocoDbDao } from '../dao/nocodb.dao.ts'
import type { ClinicalActor, ClinicalRecordInput, EvaluationInput, ProgressInput } from '../models/clinical.ts'

const clean = (v: unknown, max = 3000) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const idOk = (v: unknown) => Number.isSafeInteger(Number(v)) && Number(v) > 0
const dateOk = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const allowedStatus = ['Activo', 'Alta', 'Suspendido']

export class ClinicalService {
  private records: NocoDbDao
  private evaluations: NocoDbDao
  private progress: NocoDbDao
  private patients: NocoDbDao
  constructor(records: NocoDbDao, evaluations: NocoDbDao, progress: NocoDbDao, patients: NocoDbDao) { this.records = records; this.evaluations = evaluations; this.progress = progress; this.patients = patients }
  private canSee(record: any, actor: ClinicalActor) {
    return actor.role === 'admin' || String(record.fields?.ProfesionalCorreo || '').toLowerCase() === actor.email.toLowerCase()
  }
  private linkedId(r: any) { return Number((r.fields?.Historia as any)?.[0]?.id ?? r.fields?.Historia) }
  async listPatients(_actor: ClinicalActor) {
    const all = await this.patients.list()
    return all.map(r => ({ id: r.id, ...r.fields }))
  }
  async listRecords(actor: ClinicalActor) {
    const all = await this.records.list()
    return all.filter(r => this.canSee(r, actor)).map(r => ({ id: r.id, ...r.fields }))
  }
  async getRecord(id: number, actor: ClinicalActor) {
    if (!idOk(id)) throw new Error('Identificador de historia clínica inválido.')
    const row = await this.records.get(id)
    if (!row || !this.canSee(row, actor)) throw new Error('Historia clínica no encontrada.')
    return { id: row.id, ...row.fields }
  }
  async createRecord(input: ClinicalRecordInput, actor: ClinicalActor) {
    if (!idOk(input.pacienteId)) throw new Error('Selecciona un paciente válido.')
    try { if (!(await this.patients.get(input.pacienteId))) throw new Error('Selecciona un paciente válido.') }
    catch (e) { if (e instanceof Error && /Selecciona/.test(e.message)) throw e; throw new Error(`[paso 1: validar paciente, v2] ${e instanceof Error ? e.message : e}`) }
    const motivo = clean(input.motivoConsulta, 500)
    if (motivo.length < 5) throw new Error('El motivo de consulta debe tener al menos 5 caracteres.')
    const status = input.estado || 'Activo'
    if (!allowedStatus.includes(status)) throw new Error('Estado de historia clínica inválido.')
    try { return await this.records.create({
      Paciente: [{ id: input.pacienteId }], MotivoConsulta: motivo,
      Antecedentes: clean(input.antecedentes), Alergias: clean(input.alergias),
      Medicamentos: clean(input.medicamentos), Diagnostico: clean(input.diagnostico),
      Objetivos: clean(input.objetivos), PlanTratamiento: clean(input.planTratamiento),
      Estado: status, ProfesionalCorreo: actor.email.toLowerCase(), ProfesionalNombre: actor.name,
      FechaCreacion: new Date().toISOString()
    }) } catch (e) { throw new Error(`[paso 2: crear historia, v2] ${e instanceof Error ? e.message : e}`) }
  }
  async updateRecord(id: number, input: Partial<ClinicalRecordInput>, actor: ClinicalActor) {
    await this.getRecord(id, actor)
    const fields: Record<string, unknown> = {}
    const map: [keyof ClinicalRecordInput, string, number][] = [
      ['motivoConsulta','MotivoConsulta',500],['antecedentes','Antecedentes',3000],['alergias','Alergias',2000],
      ['medicamentos','Medicamentos',2000],['diagnostico','Diagnostico',2000],['objetivos','Objetivos',2000],['planTratamiento','PlanTratamiento',3000]
    ]
    for (const [key, col, max] of map) if (input[key] !== undefined) {
      const value = clean(input[key], max)
      if (key === 'motivoConsulta' && value.length < 5) throw new Error('El motivo de consulta debe tener al menos 5 caracteres.')
      fields[col] = value || null
    }
    if (input.estado !== undefined) { if (!allowedStatus.includes(input.estado)) throw new Error('Estado de historia clínica inválido.'); fields.Estado = input.estado }
    if (input.pacienteId !== undefined) throw new Error('No se permite cambiar el paciente de una historia clínica existente.')
    if (!Object.keys(fields).length) throw new Error('No hay campos para actualizar.')
    await this.records.update(id, fields)
    return { id, ...fields }
  }
  async deleteRecord(id: number, actor: ClinicalActor) {
    await this.getRecord(id, actor) // verifica que existe y que el usuario tiene permiso
    const [evals, sessions] = [await this.evaluations.list(), await this.progress.list()]
    for (const r of evals.filter(r => this.linkedId(r) === id)) await this.evaluations.delete(r.id)
    for (const r of sessions.filter(r => this.linkedId(r) === id)) await this.progress.delete(r.id)
    await this.records.delete(id)
    return { id, deleted: true }
  }
  async listEvaluations(actor: ClinicalActor, recordId?: number) {
    if (recordId) { await this.getRecord(recordId, actor); return (await this.evaluations.list()).filter(r => this.linkedId(r) === recordId).map(r => ({ id: r.id, ...r.fields })) }
    const [all, records] = await Promise.all([this.evaluations.list(), this.records.list()])
    const visible = new Set(records.filter(r => this.canSee(r, actor)).map(r => r.id))
    return all.filter(r => visible.has(this.linkedId(r))).map(r => ({ id: r.id, ...r.fields }))
  }
  async createEvaluation(input: EvaluationInput, actor: ClinicalActor) {
    await this.getRecord(input.historiaId, actor)
    if (!Number.isInteger(input.evaDolor) || input.evaDolor < 0 || input.evaDolor > 10) throw new Error('La escala EVA debe estar entre 0 y 10.')
    const date = input.fecha || new Date().toISOString().slice(0,10)
    if (!dateOk(date)) throw new Error('La fecha de evaluación no es válida.')
    return this.evaluations.create({ Historia: [{ id: input.historiaId }], Fecha: `${date}T00:00:00.000Z`, EVADolor: input.evaDolor, Movilidad: clean(input.movilidad), FuerzaMuscular: clean(input.fuerzaMuscular), PruebasFuncionales: clean(input.pruebasFuncionales), Observaciones: clean(input.observaciones), ProfesionalCorreo: actor.email.toLowerCase() })
  }
  async listProgress(actor: ClinicalActor, recordId?: number) {
    if (recordId) { await this.getRecord(recordId, actor); return (await this.progress.list()).filter(r => this.linkedId(r) === recordId).map(r => ({ id: r.id, ...r.fields })) }
    const [all, records] = await Promise.all([this.progress.list(), this.records.list()])
    const visible = new Set(records.filter(r => this.canSee(r, actor)).map(r => r.id))
    return all.filter(r => visible.has(this.linkedId(r))).map(r => ({ id: r.id, ...r.fields }))
  }
  async createProgress(input: ProgressInput, actor: ClinicalActor) {
    await this.getRecord(input.historiaId, actor)
    if (!Number.isInteger(input.numeroSesion) || input.numeroSesion < 1 || input.numeroSesion > 500) throw new Error('El número de sesión debe estar entre 1 y 500.')
    const intervencion = clean(input.intervencion, 2000)
    if (intervencion.length < 5) throw new Error('Describe la intervención realizada.')
    if (input.evaDolor !== undefined && (!Number.isInteger(input.evaDolor) || input.evaDolor < 0 || input.evaDolor > 10)) throw new Error('La escala EVA debe estar entre 0 y 10.')
    const date = input.fecha || new Date().toISOString().slice(0,10)
    if (!dateOk(date)) throw new Error('La fecha de sesión no es válida.')
    return this.progress.create({ Historia: [{ id: input.historiaId }], Fecha: `${date}T00:00:00.000Z`, NumeroSesion: input.numeroSesion, Intervencion: intervencion, RespuestaPaciente: clean(input.respuestaPaciente), EVADolor: input.evaDolor ?? null, Recomendaciones: clean(input.recomendaciones), ProfesionalCorreo: actor.email.toLowerCase() })
  }
}
