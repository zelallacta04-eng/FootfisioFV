import { useEffect, useState } from 'react'

type Patient = { id:number; Nombres?:string; Apellidos?:string; nombres?:string; apellidos?:string }
type RecordItem = { id:number; Paciente?:any; MotivoConsulta?:string; Antecedentes?:string; Alergias?:string; Medicamentos?:string; Diagnostico?:string; Objetivos?:string; PlanTratamiento?:string; Estado?:string; ProfesionalNombre?:string }
type Item = { id:number; [key:string]:any }
const request = async (path:string, init?:RequestInit) => {
  const response = await fetch(`/api/clinical/${path}`, { credentials:'same-origin', ...init, headers:{'content-type':'application/json', ...(init?.headers||{})} })
  const body = await response.json().catch(()=>({error:'Respuesta inválida del servidor.'}))
  if (!response.ok) throw new Error(body.error || 'No se pudo completar la operación.')
  return body.data
}
const inputStyle:React.CSSProperties={width:'100%',padding:'10px 12px',border:'1px solid #d7e2da',borderRadius:9,font:'inherit',boxSizing:'border-box',background:'#fff'}
const labelStyle:React.CSSProperties={display:'grid',gap:6,fontSize:13,color:'#385344',fontWeight:600}
export default function ClinicalRecordsPage({ focusPatient = '' }: { focusPatient?: string } = {}){
  const [patients,setPatients]=useState<Patient[]>([]),[records,setRecords]=useState<RecordItem[]>([]),[selected,setSelected]=useState<number|null>(null)
  const [evaluations,setEvaluations]=useState<Item[]>([]),[progress,setProgress]=useState<Item[]>([])
  const [view,setView]=useState<'list'|'detail'>('list')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState<'record'|'evaluation'|'progress'>('record')
  const [form,setForm]=useState({pacienteId:'',motivoConsulta:'',antecedentes:'',alergias:'',medicamentos:'',diagnostico:'',objetivos:'',planTratamiento:''})
  const [evaluation,setEvaluation]=useState({evaDolor:'0',movilidad:'',fuerzaMuscular:'',pruebasFuncionales:'',observaciones:''})
  const [session,setSession]=useState({numeroSesion:'1',intervencion:'',respuestaPaciente:'',evaDolor:'',recomendaciones:''})
  const refresh=async()=>{const [p,r]=await Promise.all([request('patients'),request('records')]);setPatients(p);setRecords(r)}
  useEffect(()=>{refresh().catch(e=>setError(e.message))},[])
  // Si se llega desde una cita: abre el expediente de ese paciente, o deja listo el formulario para crearlo.
  const [enfocado,setEnfocado]=useState('')
  useEffect(()=>{
    if(!focusPatient||enfocado===focusPatient||!patients.length) return
    const limpio=(t:string)=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase()
    const paciente=patients.find(x=>limpio(`${x.Nombres||x.nombres||''} ${x.Apellidos||x.apellidos||''}`)===limpio(focusPatient))
    setEnfocado(focusPatient)
    if(!paciente) return
    const expediente=records.find(r=>Number((Array.isArray(r.Paciente)?r.Paciente[0]:r.Paciente)?.id || r.Paciente)===paciente.id)
    setView('detail')
    if(expediente){setSelected(expediente.id);setTab('record')}
    else{setSelected(null);setForm(f=>({...f,pacienteId:String(paciente.id)}))}
  },[focusPatient,patients,records,enfocado])
  useEffect(()=>{if(!selected){setEvaluations([]);setProgress([]);return} Promise.all([request(`evaluations?historiaId=${selected}`),request(`progress?historiaId=${selected}`)]).then(([e,p])=>{setEvaluations(e);setProgress(p)}).catch(e=>setError(e.message))},[selected])
  const patientId=(record:RecordItem)=>Number((Array.isArray(record.Paciente)?record.Paciente[0]:record.Paciente)?.id || record.Paciente)
  const patientName=(id:number)=>{const p=patients.find(x=>x.id===id);return p?`${p.Nombres||p.nombres||''} ${p.Apellidos||p.apellidos||''}`.trim():`Paciente #${id}`}
  const submit=async(fn:()=>Promise<any>)=>{setBusy(true);setError('');try{await fn();await refresh()}catch(e){setError(e instanceof Error?e.message:'Error inesperado.')}finally{setBusy(false)}}
  const active=records.find(r=>r.id===selected)
  return <div className="clin-page" style={{maxWidth:1200,margin:'0 auto',color:'#183b2b'}}>
    <div className="clin-head" style={{marginBottom:22}}><div style={{fontSize:12,color:'#64816e',fontWeight:700,letterSpacing:1}}>ATENCIÓN CLÍNICA</div><h1 className="clin-title" style={{fontSize:30,margin:'6px 0'}}>Historias clínicas</h1><p style={{color:'#718477',margin:0}}>Expedientes, evaluaciones físicas y evolución terapéutica. Acceso restringido al personal clínico autorizado.</p></div>
    {error&&<div role="alert" style={{background:'#fff1f0',border:'1px solid #fecaca',color:'#991b1b',padding:12,borderRadius:10,marginBottom:16}}>{error}</div>}
    <div className={`clin-layout ${view==='detail'?'is-detail':'is-list'}`}>
      <section className="clin-panel clin-list-panel">
        <div className="clin-list-head"><h2 style={{fontSize:17,margin:0}}>Expedientes ({records.length})</h2><button type="button" className="clin-new-mobile" onClick={()=>{setSelected(null);setView('detail')}}>+ Nueva historia</button></div>
        <div className="clin-list">{records.map(r=><button key={r.id} onClick={()=>{setSelected(r.id);setTab('record');setView('detail')}} className="clin-record-btn" style={{textAlign:'left',padding:12,borderRadius:10,border:selected===r.id?'2px solid #2d6a4f':'1px solid #e3ebe5',background:selected===r.id?'#eff8f1':'#fff',cursor:'pointer'}}><strong style={{display:'block'}}>{patientName(patientId(r))}</strong><span style={{fontSize:12,color:'#718477'}}>{r.Diagnostico||r.MotivoConsulta||'Sin diagnóstico registrado'} · {r.Estado||'Activo'}</span></button>)}{!records.length&&<p style={{color:'#718477',fontSize:13}}>Todavía no hay historias clínicas.</p>}</div>
      </section>
      <section className="clin-panel clin-detail-panel">
        <button type="button" className="clin-back" onClick={()=>setView('list')}>← Expedientes</button>
        <div className="clin-detail-head" style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><h2 style={{fontSize:17,margin:0}}>{active?`Expediente #${active.id}`:'Nueva historia clínica'}</h2>{active&&<span style={{fontSize:12,color:'#64816e'}}>Paciente: {patientName(patientId(active))}</span>}</div>
        {!active?<form onSubmit={e=>{e.preventDefault();submit(async()=>{const created=await request('records',{method:'POST',body:JSON.stringify({...form,pacienteId:Number(form.pacienteId)})});setSelected(Number(created.id));setForm({pacienteId:'',motivoConsulta:'',antecedentes:'',alergias:'',medicamentos:'',diagnostico:'',objetivos:'',planTratamiento:''})})}} className="clin-form" style={{display:'grid',gap:12,marginTop:16}}>
          <label style={labelStyle}>Paciente<select required style={inputStyle} value={form.pacienteId} onChange={e=>setForm({...form,pacienteId:e.target.value})}><option value="">Seleccionar paciente</option>{patients.map(p=><option key={p.id} value={p.id}>{`${p.Nombres||p.nombres||''} ${p.Apellidos||p.apellidos||''}`.trim()} · #{p.id}</option>)}</select></label>
          {([['motivoConsulta','Motivo de consulta'],['antecedentes','Antecedentes'],['alergias','Alergias'],['medicamentos','Medicamentos'],['diagnostico','Diagnóstico'],['objetivos','Objetivos terapéuticos'],['planTratamiento','Plan de tratamiento']] as const).map(([key,title])=><label key={key} style={labelStyle}>{title}<textarea required={key==='motivoConsulta'} rows={key==='motivoConsulta'?2:3} style={inputStyle} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
          <button disabled={busy||!patients.length} className="btn-primary">{busy?'Guardando…':'Crear historia clínica'}</button>
        </form>:<>
          <div className="clin-toolbar" style={{display:'flex',gap:8,margin:'16px 0',flexWrap:'wrap'}}><div className="clin-tabs" role="tablist">{(['record','evaluation','progress'] as const).map(t=><button key={t} role="tab" aria-selected={tab===t} className="clin-tab" onClick={()=>setTab(t)} style={{padding:'8px 12px',borderRadius:9,border:'1px solid #dce7df',background:tab===t?'#e8f5ec':'#fff',color:'#24563b',cursor:'pointer'}}>{t==='record'?'Resumen':t==='evaluation'?'Evaluación física':'Evolución'}</button>)}</div><div className="clin-actions"><button onClick={()=>setSelected(null)} style={{marginLeft:'auto',padding:'8px 12px',borderRadius:9,border:'1px solid #dce7df',background:'#fff',cursor:'pointer'}}>Nueva historia</button><button disabled={busy} onClick={()=>{if(!window.confirm('¿Eliminar esta historia clínica junto con sus evaluaciones y sesiones? Esta acción no se puede deshacer.'))return;submit(async()=>{await request(`records/${selected}`,{method:'DELETE'});setSelected(null);setView('list')})}} style={{padding:'8px 12px',borderRadius:9,border:'1px solid #f0c4c4',background:'#fff5f5',color:'#9b1c1c',cursor:'pointer'}}>Eliminar historia</button></div></div>
          {tab==='record'&&<div className="clin-summary" style={{display:'grid',gap:12}}>{[['Motivo de consulta',active.MotivoConsulta],['Antecedentes',active.Antecedentes],['Alergias',active.Alergias],['Medicamentos',active.Medicamentos],['Diagnóstico',active.Diagnostico],['Objetivos',active.Objetivos],['Plan de tratamiento',active.PlanTratamiento]].map(([k,v])=><div key={String(k)} style={{padding:12,background:'#f7faf7',borderRadius:9}}><strong style={{fontSize:13}}>{k}</strong><div style={{whiteSpace:'pre-wrap',fontSize:14,color:'#526b5b',marginTop:5}}>{String(v||'No registrado')}</div></div>)}</div>}
          {tab==='evaluation'&&<><form onSubmit={e=>{e.preventDefault();submit(async()=>{await request('evaluations',{method:'POST',body:JSON.stringify({...evaluation,historiaId:selected,evaDolor:Number(evaluation.evaDolor)})});const list=await request(`evaluations?historiaId=${selected}`);setEvaluations(list)})}} className="clin-form" style={{display:'grid',gap:10}}><label style={labelStyle}>Dolor (EVA 0–10)<input type="number" min="0" max="10" required style={inputStyle} value={evaluation.evaDolor} onChange={e=>setEvaluation({...evaluation,evaDolor:e.target.value})}/></label>{(['movilidad','fuerzaMuscular','pruebasFuncionales','observaciones'] as const).map(k=><label key={k} style={labelStyle}>{({movilidad:'Movilidad articular',fuerzaMuscular:'Fuerza muscular',pruebasFuncionales:'Pruebas funcionales',observaciones:'Observaciones'} as any)[k]}<textarea rows={2} style={inputStyle} value={evaluation[k]} onChange={e=>setEvaluation({...evaluation,[k]:e.target.value})}/></label>)}<button disabled={busy} className="btn-primary">Registrar evaluación</button></form><h3>Evaluaciones registradas</h3>{evaluations.map(x=><p key={x.id} style={{padding:10,background:'#f7faf7',borderRadius:8}}>EVA {x.EVADolor}/10 · {String(x.Fecha||'').slice(0,10)} · {x.Observaciones||'Sin observaciones'}</p>)}</>}
          {tab==='progress'&&<><form onSubmit={e=>{e.preventDefault();submit(async()=>{await request('progress',{method:'POST',body:JSON.stringify({...session,historiaId:selected,numeroSesion:Number(session.numeroSesion),evaDolor:session.evaDolor===''?undefined:Number(session.evaDolor)})});const list=await request(`progress?historiaId=${selected}`);setProgress(list)})}} className="clin-form" style={{display:'grid',gap:10}}><label style={labelStyle}>Número de sesión<input type="number" min="1" max="500" required style={inputStyle} value={session.numeroSesion} onChange={e=>setSession({...session,numeroSesion:e.target.value})}/></label><label style={labelStyle}>Intervención realizada<textarea required minLength={5} rows={3} style={inputStyle} value={session.intervencion} onChange={e=>setSession({...session,intervencion:e.target.value})}/></label><label style={labelStyle}>Respuesta del paciente<textarea rows={2} style={inputStyle} value={session.respuestaPaciente} onChange={e=>setSession({...session,respuestaPaciente:e.target.value})}/></label><label style={labelStyle}>Dolor EVA (opcional)<input type="number" min="0" max="10" style={inputStyle} value={session.evaDolor} onChange={e=>setSession({...session,evaDolor:e.target.value})}/></label><label style={labelStyle}>Recomendaciones<textarea rows={2} style={inputStyle} value={session.recomendaciones} onChange={e=>setSession({...session,recomendaciones:e.target.value})}/></label><button disabled={busy} className="btn-primary">Registrar evolución</button></form><h3>Sesiones registradas</h3>{progress.map(x=><div key={x.id} style={{padding:12,background:'#f7faf7',borderRadius:9,marginTop:8}}><strong>Sesión {x.NumeroSesion} · {String(x.Fecha||'').slice(0,10)}</strong><p>{x.Intervencion}</p><small>{x.RespuestaPaciente} {x.EVADolor!==null&&x.EVADolor!==undefined?`· EVA ${x.EVADolor}/10`:''}</small></div>)}</>}
        </>}
      </section>
    </div>
  </div>
}
