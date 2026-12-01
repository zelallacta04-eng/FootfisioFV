import test from 'node:test'
import assert from 'node:assert/strict'
import { ClinicalService } from '../server/services/clinical.service.ts'

class MemoryDao {
  constructor(rows=[]) { this.rows=rows; this.next=10 }
  async list(){ return this.rows }
  async get(id){ return this.rows.find(r=>r.id===id)||null }
  async create(fields){ const row={id:this.next++,fields}; this.rows.push(row); return row }
  async update(id,fields){ const row=await this.get(id); if(row) row.fields={...row.fields,...fields} }
  async delete(id){ this.rows=this.rows.filter(r=>r.id!==id) }
}
const actor={email:'fisio@footfisio.com',name:'Fisio',role:'therapist'}
function setup(){const records=new MemoryDao(), evaluations=new MemoryDao(), progress=new MemoryDao(), patients=new MemoryDao([{id:1,fields:{Nombres:'Paciente'}}]); return {service:new ClinicalService(records,evaluations,progress,patients),records,evaluations,progress}}
test('crea historia clínica vinculada al paciente y al profesional autenticado',async()=>{
 const {service,records}=setup(); const row=await service.createRecord({pacienteId:1,motivoConsulta:'Dolor lumbar persistente'},actor)
 assert.equal(row.fields.Paciente[0].id,1); assert.equal(row.fields.ProfesionalCorreo,actor.email); assert.equal(records.rows.length,1)
})
test('rechaza escala EVA fuera del rango 0 a 10',async()=>{
 const {service}=setup(); const row=await service.createRecord({pacienteId:1,motivoConsulta:'Dolor lumbar persistente'},actor)
 await assert.rejects(()=>service.createEvaluation({historiaId:row.id,evaDolor:11},actor),/EVA debe estar entre 0 y 10/)
})
test('un fisioterapeuta no puede leer la historia creada por otro profesional',async()=>{
 const {service}=setup(); const row=await service.createRecord({pacienteId:1,motivoConsulta:'Dolor lumbar persistente'},actor)
 await assert.rejects(()=>service.getRecord(row.id,{email:'otro@footfisio.com',name:'Otro',role:'therapist'}),/no encontrada/)
})
test('admin puede consultar historias de cualquier profesional',async()=>{
 const {service}=setup(); const row=await service.createRecord({pacienteId:1,motivoConsulta:'Dolor lumbar persistente'},actor)
 const found=await service.getRecord(row.id,{email:'admin@footfisio.com',name:'Admin',role:'admin'})
 assert.equal(found.id,row.id)
})
