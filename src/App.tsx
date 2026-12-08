import ClinicalRecordsPage from './ClinicalRecordsPage'
import { useState, useEffect, useRef } from 'react'
import { cargarTodo, sincronizar, NOCODB_CONFIGURADO, type Modulo, actualizarEstadoCitaPersistido, marcarCitaAtendidaPersistida, refrescarCitasPersistidas, eliminarCitaPersistida } from './services/nocodb'

// ─── Types ─────────────────────────────────────────────────────────────────

type Page = 'login' | 'inicio' | 'agenda' | 'pacientes' | 'historial' | 'pagos' | 'reportes' | 'usuarios' | 'secuencias' | 'configuracion' | 'arquitectura'
type Role = 'admin' | 'therapist' | 'receptionist'
type EntryRole = 'patient' | Role
type LoginState = 'idle' | 'success' | 'wrong-password' | 'user-not-found' | 'locked' | 'unavailable'
type AppointmentStatus = 'Atendida' | 'Confirmada' | 'En espera' | 'Cancelada' | 'No asistió' | 'Reprogramada'
type PaymentStatus = 'Pagado' | 'Pendiente' | 'Vencido'
type ActiveStatus = 'Activo' | 'Inactivo'

interface Appointment { id: number; date?: string; time: string; duration: string; patient: string; email?: string; phone?: string; initials: string; color: string; treatment: string; doctor: string; status: AppointmentStatus; attendedBy?: string; privacyAccepted?: boolean; website?: string; dni?: string }
interface Patient { id: number; name: string; initials: string; color: string; age: number; phone: string; email: string; condition: string; doctor: string; status: ActiveStatus; lastVisit: string; dni?: string }
interface Payment { id: number; patient: string; concept: string; amount: number; date: string; status: PaymentStatus; method: string }
interface HistoryEntry { id: number; patient: string; date: string; diagnosis: string; treatment: string; doctor: string; session: number; notes: string }
interface UserRecord { id: number; name: string; initials: string; color: string; role: string; email: string; phone: string; status: ActiveStatus }
interface Sequence { id: number; name: string; sessions: number; duration: string; category: string; exercises: number; status: ActiveStatus }

// ─── Auth ──────────────────────────────────────────────────────────────────

// La autenticación se realiza exclusivamente en /api/auth mediante cookie HttpOnly.

// ─── Initial Data ──────────────────────────────────────────────────────────

const INIT_APPOINTMENTS: Appointment[] = [
  { id:1, time:'09:00', duration:'50 min', patient:'María González', initials:'MG', color:'#d1fae5', treatment:'Rehabilitación de rodilla', doctor:'Dra. Elena Ruiz', status:'Atendida' },
  { id:2, time:'10:30', duration:'50 min', patient:'Carlos Martínez', initials:'CM', color:'#dbeafe', treatment:'Fisioterapia general', doctor:'Dr. Daniel Ortega', status:'Confirmada' },
  { id:3, time:'11:45', duration:'50 min', patient:'Lucía Fernández', initials:'LF', color:'#ede9fe', treatment:'Fisioterapia deportiva', doctor:'Dra. Elena Ruiz', status:'Confirmada' },
  { id:4, time:'14:00', duration:'50 min', patient:'Javier Rodríguez', initials:'JR', color:'#fef3c7', treatment:'Recuperación de hombro', doctor:'Dra. Elena Ruiz', status:'En espera' },
  { id:5, time:'15:30', duration:'50 min', patient:'Ana Pérez', initials:'AP', color:'#fce7f3', treatment:'Artritis de cadera', doctor:'Dr. Daniel Ortega', status:'Confirmada' },
  { id:6, time:'17:00', duration:'30 min', patient:'Pedro Alvarado', initials:'PA', color:'#e0f2fe', treatment:'Electroestimulación', doctor:'Dra. Elena Ruiz', status:'Confirmada' },
]
const INIT_PATIENTS: Patient[] = [
  { id:1, name:'María González', initials:'MG', color:'#d1fae5', age:35, phone:'+51 911 234 567', email:'m.gonzalez@email.com', condition:'Rehabilitación de rodilla', doctor:'Dra. Elena Ruiz', status:'Activo', lastVisit:'30/09/2026' },
  { id:2, name:'Carlos Martínez', initials:'CM', color:'#dbeafe', age:42, phone:'+51 922 345 678', email:'c.martinez@email.com', condition:'Fisioterapia general', doctor:'Dr. Daniel Ortega', status:'Activo', lastVisit:'30/09/2026' },
  { id:3, name:'Lucía Fernández', initials:'LF', color:'#ede9fe', age:28, phone:'+51 933 456 789', email:'l.fernandez@email.com', condition:'Fisioterapia deportiva', doctor:'Dra. Elena Ruiz', status:'Activo', lastVisit:'30/09/2026' },
  { id:4, name:'Javier Rodríguez', initials:'JR', color:'#fef3c7', age:51, phone:'+51 944 567 890', email:'j.rodriguez@email.com', condition:'Recuperación de hombro', doctor:'Dra. Elena Ruiz', status:'Activo', lastVisit:'28/09/2026' },
  { id:5, name:'Ana Pérez', initials:'AP', color:'#fce7f3', age:63, phone:'+51 955 678 901', email:'a.perez@email.com', condition:'Artritis de cadera', doctor:'Dr. Daniel Ortega', status:'Activo', lastVisit:'25/09/2026' },
  { id:6, name:'Pedro Alvarado', initials:'PA', color:'#e0f2fe', age:39, phone:'+51 966 789 012', email:'p.alvarado@email.com', condition:'Electroestimulación lumbar', doctor:'Dra. Elena Ruiz', status:'Inactivo', lastVisit:'10/09/2026' },
]
const INIT_PAYMENTS: Payment[] = [
  { id:1, patient:'María González', concept:'Sesión de fisioterapia × 4', amount:180, date:'30/09/2026', status:'Pagado', method:'Tarjeta' },
  { id:2, patient:'Carlos Martínez', concept:'Evaluación inicial + 2 sesiones', amount:110, date:'30/09/2026', status:'Pendiente', method:'Banca móvil / Yape' },
  { id:3, patient:'Lucía Fernández', concept:'Bono 10 sesiones deportivas', amount:350, date:'29/09/2026', status:'Pagado', method:'Efectivo' },
  { id:4, patient:'Javier Rodríguez', concept:'Sesión de fisioterapia × 3', amount:135, date:'28/09/2026', status:'Vencido', method:'Efectivo' },
  { id:5, patient:'Ana Pérez', concept:'Tratamiento articular × 5', amount:225, date:'25/09/2026', status:'Pendiente', method:'Tarjeta' },
  { id:6, patient:'Pedro Alvarado', concept:'Electroestimulación × 6', amount:160, date:'10/09/2026', status:'Pagado', method:'Tarjeta' },
]
const INIT_HISTORY: HistoryEntry[] = [
  { id:1, patient:'María González', date:'30/09/2026', diagnosis:'Gonartrosis grado II', treatment:'Terapia manual + ultrasonidos', doctor:'Dra. Elena Ruiz', session:8, notes:'Mejoría notable en rango de movimiento. Continúa con ejercicios en casa.' },
  { id:2, patient:'Carlos Martínez', date:'30/09/2026', diagnosis:'Lumbalgia mecánica', treatment:'Masaje descontracturante + TENS', doctor:'Dr. Daniel Ortega', session:3, notes:'Dolor reducido un 40%. Prescripción de estiramientos diarios.' },
  { id:3, patient:'Lucía Fernández', date:'28/09/2026', diagnosis:'Tendinopatía rotuliana', treatment:'Fisioterapia deportiva + excéntricos', doctor:'Dra. Elena Ruiz', session:5, notes:'Vuelta gradual al deporte en 2 semanas.' },
  { id:4, patient:'Javier Rodríguez', date:'28/09/2026', diagnosis:'Síndrome de manguito rotador', treatment:'Movilización articular + criostasis', doctor:'Dra. Elena Ruiz', session:4, notes:'Persistencia de dolor nocturno. Se evalúa derivación a traumatología.' },
  { id:5, patient:'Ana Pérez', date:'25/09/2026', diagnosis:'Coxartrosis bilateral', treatment:'Hidroterapia + ejercicios pasivos', doctor:'Dr. Daniel Ortega', session:10, notes:'Paciente colaboradora. Se trabaja la marcha y el equilibrio.' },
]
const INIT_USERS: UserRecord[] = [
  { id:1, name:'Elena Ruiz', initials:'ER', color:'#d1fae5', role:'Fisioterapeuta', email:'e.ruiz@footfisio.com', phone:'+51 911 100 200', status:'Activo' },
  { id:2, name:'Daniel Ortega', initials:'DO', color:'#dbeafe', role:'Fisioterapeuta', email:'d.ortega@footfisio.com', phone:'+51 922 200 300', status:'Activo' },
  { id:3, name:'Carmen López', initials:'CL', color:'#fce7f3', role:'Recepcionista', email:'c.lopez@footfisio.com', phone:'+51 933 300 400', status:'Activo' },
  { id:4, name:'Administrador', initials:'AD', color:'#fef3c7', role:'Administrador', email:'admin@footfisio.com', phone:'+51 944 400 500', status:'Activo' },
]
const INIT_SEQUENCES: Sequence[] = [
  { id:1, name:'Protocolo rodilla post-cirugía', sessions:12, duration:'50 min', category:'Rehabilitación', exercises:8, status:'Activo' },
  { id:2, name:'Fisioterapia deportiva intensiva', sessions:8, duration:'60 min', category:'Deportiva', exercises:12, status:'Activo' },
  { id:3, name:'Recuperación de hombro', sessions:10, duration:'45 min', category:'Rehabilitación', exercises:6, status:'Activo' },
  { id:4, name:'Tratamiento lumbar crónico', sessions:16, duration:'40 min', category:'Columna', exercises:9, status:'Activo' },
  { id:5, name:'Electroestimulación muscular', sessions:6, duration:'30 min', category:'Electroterapia', exercises:4, status:'Inactivo' },
]

const AVATAR_COLORS = ['#d1fae5','#dbeafe','#ede9fe','#fce7f3','#fef3c7','#e0f2fe','#fce4d6','#f0fdf4']
function getInitials(name: string) { return name.split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase() }
// ── Celulares de Perú: prefijo +51 fijo y exactamente 9 dígitos ──
const soloCelular = (v?: string) => {
  let d = (v || '').replace(/\D/g, '')
  if (d.length > 9 && d.startsWith('51')) d = d.slice(2) // al pegar un número con +51
  return d.slice(0, 9)
}
const celularInicial = (v?: string) => { const d = (v || '').replace(/\D/g, ''); return d.length > 9 ? d.slice(-9) : d }
const formatoCelular = (d: string) => d.length === 9 ? `+51 ${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}` : ''
function PhoneInput({ value, onChange, required, disabled, id, invalid, quiet, onBlur }: { value: string; onChange: (v: string) => void; required?: boolean; disabled?: boolean; id?: string; invalid?: boolean; quiet?: boolean; onBlur?: () => void }) {
  const incompleto = !quiet && value.length > 0 && value.length < 9
  return (
    <div>
      <div style={{ position:'relative', opacity: disabled ? 0.6 : 1 }}>
        <span style={{ position:'absolute', left:14, top:'50%', transform:'translateY(-50%)', fontSize:14, fontWeight:600, color:'#456657', pointerEvents:'none' }}>+51</span>
        <input id={id} name={id ? 'tel' : undefined} type="text" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{9}" title="Ingresa los 9 dígitos del celular" value={value} disabled={disabled} required={required}
          aria-invalid={invalid || undefined} onBlur={onBlur}
          onChange={e => onChange(soloCelular(e.target.value))} placeholder="999 999 999" style={{ paddingLeft:52, ...(invalid ? { borderColor:'#dc2626' } : {}) }} />
      </div>
      {incompleto && <span style={{ display:'block', marginTop:5, color:'#b91c1c', fontSize:12 }}>Ingresa los 9 dígitos del celular ({value.length}/9)</span>}
    </div>
  )
}
let nextId = 100
// Se activa cuando la tabla Pacientes ya tiene la columna DNI (misma variable que usa el servidor).
const DNI_HABILITADO = import.meta.env.VITE_PACIENTES_COLUMNA_DNI === 'true'

// ─── Icons ─────────────────────────────────────────────────────────────────

const Ic = {
  Home: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  Calendar: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
  Users: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  Clipboard: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>,
  Card: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  Bar: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>,
  User: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  Activity: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  Settings: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  Heart: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>,
  Chevron: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>,
  Arrow: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>,
  Plus: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  Search: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  Lock: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>,
  Mail: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>,
  Check: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  X: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Eye: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
  EyeOff: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>,
  List: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
  Edit: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
  Trash: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>,
  Shield: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 1l9 4v6c0 5.5-3.8 10.7-9 12C3.8 21.7 3 16.5 3 11V5l9-4z"/></svg>,
  Filter: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>,
}

// ─── Utilities ─────────────────────────────────────────────────────────────

const PulseLogo = () => (
  <div style={{ width:38, height:38, background:'#2d6a4f', borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
  </div>
)

function Avatar({ initials, color, size = 36 }: { initials: string; color: string; size?: number }) {
  return (
    <div style={{ width:size, height:size, borderRadius:'50%', background:color, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, fontSize:size*0.35, fontWeight:700, color:'#1a3d2b' }}>
      {initials}
    </div>
  )
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div className="ui-card" style={{ background:'white', borderRadius:14, border:'1px solid #e2ebe5', padding:24, ...style }}>{children}</div>
}

function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="page-header" style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:28 }}>
      <div>
        <h1 style={{ fontFamily:'Instrument Sans', fontSize:24, fontWeight:700, color:'#162d20', margin:0, letterSpacing:'-0.5px' }}>{title}</h1>
        {sub && <p style={{ fontSize:14, color:'#6b8c78', marginTop:4, margin:'4px 0 0' }}>{sub}</p>}
      </div>
      {action}
    </div>
  )
}

function StatCard({ icon, label, value, sub, iconBg }: { icon: React.ReactNode; label: string; value: string; sub: string; iconBg: string }) {
  return (
    <div className="stat-card" style={{ background:'white', borderRadius:14, border:'1px solid #e2ebe5', padding:'20px 22px' }}>
      <div style={{ width:44, height:44, borderRadius:12, background:iconBg, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:14, color:'#2d6a4f' }}>{icon}</div>
      <div style={{ fontSize:13, color:'#6b8c78', marginBottom:6 }}>{label}</div>
      <div style={{ fontFamily:'Instrument Sans', fontSize:34, fontWeight:700, color:'#162d20', lineHeight:1 }}>{value}</div>
      <div style={{ fontSize:12, color:'#9ca3af', marginTop:8, display:'flex', alignItems:'center', gap:4 }}>
        <span style={{ width:6, height:6, borderRadius:'50%', background:'#52b788', display:'inline-block' }}/>{sub}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    'Atendida':'badge-atendida','Confirmada':'badge-confirmada','En espera':'badge-espera',
    'Cancelada':'badge-cancelada','Reprogramada':'badge-pendiente','No asistió':'badge-noasistio','Por cerrar':'badge-porcerrar','Pagado':'badge-pagado','Pendiente':'badge-pendiente',
    'Vencido':'badge-vencido','Activo':'badge-activo','Inactivo':'badge-inactivo'
  }
  return <span className={cls[status] || 'badge-confirmada'}>{status}</span>
}

// ─── Access Denied ─────────────────────────────────────────────────────────

function AccessDenied() {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:400, gap:16, textAlign:'center' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'#fee2e2', display:'flex', alignItems:'center', justifyContent:'center', color:'#ef4444' }}>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
      </div>
      <div>
        <h3 style={{ fontFamily:'Instrument Sans', fontSize:20, fontWeight:700, color:'#162d20', margin:'0 0 8px' }}>Acceso restringido</h3>
        <p style={{ fontSize:14, color:'#6b8c78', margin:0, maxWidth:340 }}>Esta sección es exclusiva para administradores. Contacta con tu administrador si necesitas acceso.</p>
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:6, background:'#fef3c7', border:'1px solid #fde68a', borderRadius:8, padding:'8px 16px', fontSize:13, color:'#92400e', fontWeight:500 }}>
        <Ic.Shield /> Solo administradores
      </div>
    </div>
  )
}

// ─── Modal ─────────────────────────────────────────────────────────────────

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(22,45,32,0.55)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', backdropFilter:'blur(2px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal-box" style={{ background:'white', borderRadius:18, padding:'28px 32px', width:`min(${wide ? 700 : 520}px, 95vw)`, maxHeight:'90vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(22,45,32,0.25)' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:24 }}>
          <h3 style={{ fontFamily:'Instrument Sans', fontSize:19, fontWeight:700, color:'#162d20', margin:0 }}>{title}</h3>
          <button onClick={onClose} style={{ width:32, height:32, borderRadius:8, border:'none', background:'#f0f4f1', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:'#6b8c78' }}><Ic.X /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function FormField({ label, children, htmlFor, error, errorId }: { label: string; children: React.ReactNode; htmlFor?: string; error?: string; errorId?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>{label}</label>
      {children}
      {error && <span id={errorId} role="alert" style={{ display:'block', marginTop:6, color:'#b91c1c', fontSize:12 }}>{error}</span>}
    </div>
  )
}

function FormRow({ children }: { children: React.ReactNode }) {
  return <div className="form-row" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>{children}</div>
}

function ModalActions({ onClose, onSave, saveLabel = 'Guardar' }: { onClose: () => void; onSave: () => void; saveLabel?: string }) {
  return (
    <div className="modal-actions" style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:24 }}>
      <button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" onClick={onSave}>{saveLabel}</button>
    </div>
  )
}

const SLOT_TIMES_UI = ['09:00', '10:30', '11:45', '14:00', '15:30', '17:00']

// ─── Appointment Form ──────────────────────────────────────────────────────

function AppointmentForm({ initial, patientNames, doctorNames = [], onSave, onClose, lockPeople = false }: {
  initial?: Partial<Appointment>; patientNames: string[]; doctorNames?: string[]; onSave: (a: Appointment) => void; onClose: () => void; lockPeople?: boolean
}) {
  const [form, setForm] = useState({
    date: initial?.date ?? limaToday(),
    time: initial?.time ?? '09:00', duration: initial?.duration ?? '50 min',
    patient: initial?.patient ?? '', treatment: initial?.treatment ?? '',
    doctor: initial?.doctor ?? doctorNames[0] ?? '', status: initial?.status ?? 'Confirmada' as AppointmentStatus,
  })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  // Horas fijas de la clínica (las mismas del formulario público). Las ocupadas se muestran tachadas.
  const [slots, setSlots] = useState<{ time: string; available: boolean }[]>(SLOT_TIMES_UI.map(time => ({ time, available: true })))
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsError, setSlotsError] = useState('')
  const [jumpNote, setJumpNote] = useState('')
  const [formError, setFormError] = useState('')
  const jumps = useRef(0)
  // Si el día elegido está lleno, al crear o reprogramar se pasa solo al siguiente día con horas libres.
  const autoJump = !initial?.id || form.status === 'Reprogramada'
  useEffect(() => {
    if (!form.date || !form.doctor) return
    let active = true
    setSlotsLoading(true); setSlotsError('')
    fetch(`/api/public/availability?date=${encodeURIComponent(form.date)}&specialist=${encodeURIComponent(form.doctor)}`)
      .then(async response => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || 'No se pudo consultar la disponibilidad.')
        return body as { closed?: boolean; data?: { time: string; available: boolean }[] }
      })
      .then(body => {
        if (!active) return
        const own = (t: string) => Boolean(initial?.id && initial.date === form.date && initial.time === t)
        const list = (body.data ?? []).map(sl => ({ time: sl.time, available: sl.available || own(sl.time) }))
        if (autoJump && form.date >= limaToday() && !list.some(sl => sl.available) && jumps.current < 14) {
          jumps.current++
          const next = new Date(`${form.date}T12:00:00Z`)
          next.setUTCDate(next.getUTCDate() + 1)
          const nextDate = next.toISOString().slice(0, 10)
          setJumpNote(`No quedaban horas libres el ${new Date(`${form.date}T12:00:00`).toLocaleDateString('es-PE', { day:'2-digit', month:'2-digit' })}: se pasó al siguiente día disponible.`)
          setForm(fm => ({ ...fm, date: nextDate }))
          return
        }
        setSlots(list); setSlotsLoading(false)
        setForm(fm => (list.some(sl => sl.time === fm.time && sl.available) || (initial?.id && fm.date === initial.date && fm.time === initial.time)) ? fm : { ...fm, time: list.find(sl => sl.available)?.time ?? '' })
      })
      .catch(error => {
        if (!active) return
        setSlots(SLOT_TIMES_UI.map(time => ({ time, available: true })))
        setSlotsError(`${error instanceof Error ? error.message : 'No se pudo consultar las horas ocupadas.'} Se validará al guardar.`)
        setSlotsLoading(false)
      })
    return () => { active = false }
  }, [form.date, form.doctor])
  const handleSave = () => {
    if (!form.patient) { setFormError('Selecciona un paciente. Si es nuevo, regístralo primero en Pacientes.'); return }
    if (!form.treatment.trim()) { setFormError('Escribe el tratamiento (por ejemplo: Fisioterapia general).'); return }
    if (!form.doctor) { setFormError('Selecciona un especialista.'); return }
    if (!form.time) { setFormError('No hay una hora libre elegida. Escoge otra fecha.'); return }
    setFormError('')
    if (form.status === 'Reprogramada' && initial?.id && form.date === initial.date && form.time === initial.time) { window.alert('Para reprogramar, cambia la fecha o la hora de la cita.'); return }
    const name = form.patient
    onSave({ id: initial?.id ?? ++nextId, ...form, email:initial?.email, phone:initial?.phone, status: form.status as AppointmentStatus, initials: getInitials(name), color: initial?.color ?? AVATAR_COLORS[nextId % AVATAR_COLORS.length] })
    onClose()
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormField label="Fecha"><input type="date" value={form.date} onChange={e => { jumps.current = 0; setJumpNote(''); set('date', e.target.value) }} /></FormField>
        <FormField label="Hora">
          <div role="radiogroup" aria-busy={slotsLoading} style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8 }}>
            {slots.map(slot => {
              const selected = form.time === slot.time
              return <button key={slot.time} type="button" role="radio" aria-checked={selected} disabled={!slot.available || slotsLoading}
                onClick={() => set('time', slot.time)} title={slot.available ? undefined : 'Horario ocupado'}
                style={{ padding:'10px 0', borderRadius:10, fontSize:14, fontWeight:600, cursor:slot.available ? 'pointer' : 'not-allowed', fontFamily:'Inter',
                  border:`1.5px solid ${selected ? '#2d6a4f' : '#d5e3da'}`, background:selected ? '#2d6a4f' : slot.available ? 'white' : '#f1f5f2',
                  color:selected ? 'white' : slot.available ? '#162d20' : '#8a9d92', textDecoration:slot.available ? 'none' : 'line-through', opacity:slotsLoading ? 0.6 : 1 }}>{slot.time}</button>
            })}
          </div>
          <p aria-live="polite" style={{ margin:'6px 0 0', fontSize:12, color: slotsError ? '#b91c1c' : jumpNote ? '#92400e' : '#4f6b5b' }}>
            {slotsLoading ? 'Consultando horas disponibles…' : slotsError || jumpNote || (slots.length > 0 && !slots.some(sl => sl.available) ? 'No quedan horas libres ese día. Prueba con otra fecha.' : 'Las horas tachadas ya están ocupadas.')}
          </p>
        </FormField>
        <FormRow>
          <FormField label="Estado">
            <select value={form.status} onChange={e => set('status', e.target.value)}>
              {(['Confirmada','En espera','Atendida','No asistió','Reprogramada', ...(initial?.status === 'Cancelada' ? ['Cancelada'] : [])] as AppointmentStatus[]).map(s => <option key={s}>{s}</option>)}
            </select>
            {form.status === 'Reprogramada' && <span style={{ display:'block', marginTop:6, fontSize:12, color:'#92400e' }}>Cambia la fecha y la hora de arriba por las nuevas.</span>}
          </FormField>
          <div />
        </FormRow>
        <FormField label="Paciente">
          <select value={form.patient} disabled={lockPeople} onChange={e => set('patient', e.target.value)}>
            <option value="">Seleccionar paciente...</option>
            {patientNames.map(n => <option key={n}>{n}</option>)}
          </select>
        </FormField>
        <FormField label="Tratamiento"><input type="text" value={form.treatment} onChange={e => set('treatment', e.target.value)} placeholder="Ej. Fisioterapia general" /></FormField>
        <FormField label="Especialista">
          <select value={form.doctor} disabled={lockPeople} onChange={e => set('doctor', e.target.value)}>
            {Array.from(new Set([form.doctor, ...doctorNames].filter(Boolean))).map(d => <option key={d}>{d}</option>)}
          </select>
        </FormField>
      </div>
      {formError && <span role="alert" style={{ display:'block', marginTop:12, color:'#b91c1c', fontSize:13, fontWeight:600 }}>{formError}</span>}
      <ModalActions onClose={onClose} onSave={handleSave} saveLabel={initial?.id ? 'Actualizar cita' : 'Crear cita'} />
    </>
  )
}

// ─── Patient Form ──────────────────────────────────────────────────────────

function PatientForm({ initial, doctorNames = [], onSave, onClose }: {
  initial?: Partial<Patient>; doctorNames?: string[]; onSave: (p: Patient) => void; onClose: () => void
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '', age: String(initial?.age ?? ''), phone: celularInicial(initial?.phone),
    email: initial?.email ?? '', condition: initial?.condition ?? '', dni: initial?.dni ?? '',
    doctor: initial?.doctor ?? doctorNames[0] ?? '', status: initial?.status ?? 'Activo' as ActiveStatus,
  })
  const [dniError,setDniError] = useState('')
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = () => {
    if (!form.name || !form.condition) return
    if (form.phone && form.phone.length !== 9) return
    // En recepción el DNI es obligatorio (en la web de solicitud de citas es opcional).
    if (DNI_HABILITADO && !/^\d{8}$/.test(form.dni)) { setDniError(form.dni ? 'El DNI debe tener 8 dígitos.' : 'El DNI es obligatorio para registrar al paciente en recepción.'); return }
    onSave({
      id: initial?.id ?? ++nextId, name: form.name, initials: getInitials(form.name),
      color: initial?.color ?? AVATAR_COLORS[nextId % AVATAR_COLORS.length],
      age: parseInt(form.age) || 0, phone: formatoCelular(form.phone), email: form.email,
      condition: form.condition, doctor: form.doctor, status: form.status as ActiveStatus, dni: DNI_HABILITADO ? form.dni : initial?.dni,
      lastVisit: initial?.lastVisit ?? new Date().toLocaleDateString('es-PE'),
    })
    onClose()
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormRow>
          <FormField label="Nombre completo"><input type="text" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre y apellidos" /></FormField>
          <FormField label="Edad"><input type="number" value={form.age} onChange={e => set('age', e.target.value)} placeholder="Años" min="0" max="120" /></FormField>
        </FormRow>
        <FormRow>
          <FormField label="Teléfono"><PhoneInput value={form.phone} onChange={v => set('phone', v)} /></FormField>
          <FormField label="Correo electrónico"><input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="correo@email.com" /></FormField>
        </FormRow>
        {DNI_HABILITADO && (
          <FormField label="DNI (obligatorio)" htmlFor="pf-dni" error={dniError} errorId="pf-dni-err">
            <input id="pf-dni" type="text" inputMode="numeric" maxLength={8} value={form.dni} onChange={e => { set('dni', e.target.value.replace(/\D/g, '').slice(0, 8)); setDniError('') }} placeholder="8 dígitos" aria-invalid={!!dniError} style={dniError ? { borderColor:'#dc2626' } : undefined} />
          </FormField>
        )}
        <FormField label="Condición / Motivo de consulta"><input type="text" value={form.condition} onChange={e => set('condition', e.target.value)} placeholder="Ej. Lumbalgia mecánica" /></FormField>
        <FormRow>
          <FormField label="Especialista asignado">
            <select value={form.doctor} onChange={e => set('doctor', e.target.value)}>
              {Array.from(new Set([form.doctor, ...doctorNames].filter(Boolean))).map(d => <option key={d}>{d}</option>)}
            </select>
          </FormField>
          <FormField label="Estado">
            <select value={form.status} onChange={e => set('status', e.target.value)}>
              {(['Activo','Inactivo'] as ActiveStatus[]).map(s => <option key={s}>{s}</option>)}
            </select>
          </FormField>
        </FormRow>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saveLabel={initial?.id ? 'Actualizar paciente' : 'Registrar paciente'} />
    </>
  )
}

// ─── History Form ──────────────────────────────────────────────────────────

function HistoryForm({ initial, patientNames, onSave, onClose }: {
  initial?: Partial<HistoryEntry>; patientNames: string[]; onSave: (h: HistoryEntry) => void; onClose: () => void
}) {
  const [form, setForm] = useState({
    patient: initial?.patient ?? '', date: initial?.date ?? new Date().toLocaleDateString('es-PE'),
    diagnosis: initial?.diagnosis ?? '', treatment: initial?.treatment ?? '',
    doctor: initial?.doctor ?? 'Dra. Elena Ruiz', session: String(initial?.session ?? '1'),
    notes: initial?.notes ?? '',
  })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = () => {
    if (!form.patient || !form.diagnosis) return
    onSave({ id: initial?.id ?? ++nextId, ...form, session: parseInt(form.session) || 1 })
    onClose()
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormRow>
          <FormField label="Paciente">
            <select value={form.patient} onChange={e => set('patient', e.target.value)}>
              <option value="">Seleccionar...</option>
              {patientNames.map(n => <option key={n}>{n}</option>)}
            </select>
          </FormField>
          <FormField label="Fecha"><input type="text" value={form.date} onChange={e => set('date', e.target.value)} placeholder="DD/MM/AAAA" /></FormField>
        </FormRow>
        <FormField label="Diagnóstico"><input type="text" value={form.diagnosis} onChange={e => set('diagnosis', e.target.value)} placeholder="Diagnóstico principal" /></FormField>
        <FormField label="Tratamiento aplicado"><input type="text" value={form.treatment} onChange={e => set('treatment', e.target.value)} placeholder="Técnicas y procedimientos" /></FormField>
        <FormRow>
          <FormField label="Especialista">
            <select value={form.doctor} onChange={e => set('doctor', e.target.value)}>
              {['Dra. Elena Ruiz','Dr. Daniel Ortega'].map(d => <option key={d}>{d}</option>)}
            </select>
          </FormField>
          <FormField label="Número de sesión"><input type="number" value={form.session} onChange={e => set('session', e.target.value)} min="1" /></FormField>
        </FormRow>
        <FormField label="Notas clínicas">
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={3} placeholder="Observaciones, evolución, instrucciones para el paciente..." style={{ resize:'vertical' }} />
        </FormField>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saveLabel={initial?.id ? 'Actualizar entrada' : 'Registrar entrada'} />
    </>
  )
}

// ─── Payment Form ──────────────────────────────────────────────────────────

function PaymentForm({ initial, patientNames, onSave, onClose }: {
  initial?: Partial<Payment>; patientNames: string[]; onSave: (p: Payment) => void; onClose: () => void
}) {
  const [form, setForm] = useState({
    patient: initial?.patient ?? '', concept: initial?.concept ?? '',
    amount: String(initial?.amount ?? ''), date: initial?.date ?? new Date().toLocaleDateString('es-PE'),
    status: initial?.status ?? 'Pendiente' as PaymentStatus, method: initial?.method ?? 'Tarjeta',
  })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = () => {
    if (!form.patient || !form.concept || !form.amount) return
    onSave({ id: initial?.id ?? ++nextId, ...form, amount: parseFloat(form.amount) || 0, status: form.status as PaymentStatus })
    onClose()
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormField label="Paciente">
          <select value={form.patient} onChange={e => set('patient', e.target.value)}>
            <option value="">Seleccionar paciente...</option>
            {patientNames.map(n => <option key={n}>{n}</option>)}
          </select>
        </FormField>
        <FormField label="Concepto"><input type="text" value={form.concept} onChange={e => set('concept', e.target.value)} placeholder="Ej. Sesión de fisioterapia × 4" /></FormField>
        <FormRow>
          <FormField label="Importe (S/)"><input type="number" value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0.00" min="0" step="0.01" /></FormField>
          <FormField label="Fecha"><input type="text" value={form.date} onChange={e => set('date', e.target.value)} placeholder="DD/MM/AAAA" /></FormField>
        </FormRow>
        <FormRow>
          <FormField label="Método de pago">
            <select value={form.method} onChange={e => set('method', e.target.value)}>
              {['Tarjeta','Efectivo','Banca móvil / Yape'].map(m => <option key={m}>{m}</option>)}
            </select>
          </FormField>
          <FormField label="Estado">
            <select value={form.status} onChange={e => set('status', e.target.value)}>
              {(['Pagado','Pendiente','Vencido'] as PaymentStatus[]).map(s => <option key={s}>{s}</option>)}
            </select>
          </FormField>
        </FormRow>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saveLabel={initial?.id ? 'Actualizar pago' : 'Registrar pago'} />
    </>
  )
}

// ─── User Form (admin only) ────────────────────────────────────────────────

function UserForm({ initial, onSave, onClose }: {
  initial?: Partial<UserRecord>; onSave: (u: UserRecord) => void; onClose: () => void
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '', role: initial?.role ?? 'Recepcionista',
    email: initial?.email ?? '', phone: celularInicial(initial?.phone), status: initial?.status ?? 'Activo' as ActiveStatus,
    password: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = async () => {
    if (!form.name.trim() || !form.email.trim()) { setError('Completa el nombre y el correo electrónico.'); return }
    if (form.phone && form.phone.length !== 9) { setError('El celular debe tener 9 dígitos.'); return }
    if (!initial?.id && form.password.length < 12) { setError('La contraseña debe tener al menos 12 caracteres.'); return }
    setLoading(true); setError('')
    try {
      if (!initial?.id) {
        const roleMap: Record<string, string> = { Administrador:'admin', Fisioterapeuta:'therapist', Recepcionista:'receptionist' }
        const response = await fetch('/api/auth/users', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), role: roleMap[form.role], password: form.password, status: form.status }),
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || 'No se pudo crear la cuenta de acceso.')
      }
      onSave({ id: initial?.id ?? ++nextId, name: form.name.trim(), role: form.role, email: form.email.trim(), phone: formatoCelular(form.phone), status: form.status as ActiveStatus, initials: getInitials(form.name), color: initial?.color ?? AVATAR_COLORS[nextId % AVATAR_COLORS.length] })
      onClose()
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el usuario.') }
    finally { setLoading(false) }
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormField label="Nombre completo"><input type="text" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre y apellidos" maxLength={120} /></FormField>
        <FormField label="Rol">
          <select value={form.role} onChange={e => set('role', e.target.value)}>
            {['Administrador','Fisioterapeuta','Recepcionista'].map(r => <option key={r}>{r}</option>)}
          </select>
        </FormField>
        <FormRow>
          <FormField label="Correo electrónico"><input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="correo@footfisio.com" /></FormField>
          <FormField label="Teléfono"><PhoneInput value={form.phone} onChange={v => set('phone', v)} /></FormField>
        </FormRow>
        {!initial?.id && <FormField label="Contraseña inicial (mínimo 12 caracteres)"><input type="password" value={form.password} onChange={e => set('password', e.target.value)} autoComplete="new-password" minLength={12} placeholder="Crea una contraseña segura" /></FormField>}
        <FormField label="Estado">
          <select value={form.status} onChange={e => set('status', e.target.value)}>
            {(['Activo','Inactivo'] as ActiveStatus[]).map(s => <option key={s}>{s}</option>)}
          </select>
        </FormField>
        {error && <p role="alert" style={{ margin:0, padding:10, borderRadius:8, background:'#fee2e2', color:'#991b1b', fontSize:13 }}>{error}</p>}
        {!initial?.id && <p style={{ margin:0, color:'#64756b', fontSize:12, lineHeight:1.5 }}>También se creará una cuenta en UsuariosAuth para que esta persona pueda iniciar sesión con el rol seleccionado.</p>}
      </div>
      <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:24 }}>
        <button className="btn-secondary" onClick={onClose} disabled={loading}>Cancelar</button>
        <button className="btn-primary" onClick={() => void handleSave()} disabled={loading}>{loading ? 'Creando…' : initial?.id ? 'Actualizar usuario' : 'Crear usuario y acceso'}</button>
      </div>
    </>
  )
}

// ─── Sequence Form ─────────────────────────────────────────────────────────

function SequenceForm({ initial, onSave, onClose }: {
  initial?: Partial<Sequence>; onSave: (s: Sequence) => void; onClose: () => void
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '', sessions: String(initial?.sessions ?? '8'),
    duration: initial?.duration ?? '50 min', category: initial?.category ?? 'Rehabilitación',
    exercises: String(initial?.exercises ?? '6'), status: initial?.status ?? 'Activo' as ActiveStatus,
  })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const handleSave = () => {
    if (!form.name) return
    onSave({ id: initial?.id ?? ++nextId, ...form, sessions: parseInt(form.sessions)||8, exercises: parseInt(form.exercises)||6, status: form.status as ActiveStatus })
    onClose()
  }
  return (
    <>
      <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
        <FormField label="Nombre del protocolo"><input type="text" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Ej. Protocolo rodilla post-cirugía" /></FormField>
        <FormField label="Categoría">
          <select value={form.category} onChange={e => set('category', e.target.value)}>
            {['Rehabilitación','Deportiva','Columna','Electroterapia','Neurológica','Respiratoria'].map(c => <option key={c}>{c}</option>)}
          </select>
        </FormField>
        <FormRow>
          <FormField label="Nº de sesiones"><input type="number" value={form.sessions} onChange={e => set('sessions', e.target.value)} min="1" /></FormField>
          <FormField label="Duración por sesión">
            <select value={form.duration} onChange={e => set('duration', e.target.value)}>
              {['30 min','45 min','50 min','60 min','90 min'].map(d => <option key={d}>{d}</option>)}
            </select>
          </FormField>
        </FormRow>
        <FormRow>
          <FormField label="Nº de ejercicios"><input type="number" value={form.exercises} onChange={e => set('exercises', e.target.value)} min="1" /></FormField>
          <FormField label="Estado">
            <select value={form.status} onChange={e => set('status', e.target.value)}>
              {(['Activo','Inactivo'] as ActiveStatus[]).map(s => <option key={s}>{s}</option>)}
            </select>
          </FormField>
        </FormRow>
      </div>
      <ModalActions onClose={onClose} onSave={handleSave} saveLabel={initial?.id ? 'Actualizar protocolo' : 'Crear protocolo'} />
    </>
  )
}

// ─── Confirm Delete Modal ──────────────────────────────────────────────────

function ConfirmDelete({ label, onConfirm, onClose }: { label: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title="Confirmar eliminación" onClose={onClose}>
      <p style={{ fontSize:14, color:'#4a6358', lineHeight:1.6 }}>¿Estás seguro de que deseas eliminar <strong>{label}</strong>? Esta acción no se puede deshacer.</p>
      <div style={{ display:'flex', justifyContent:'flex-end', gap:10, marginTop:20 }}>
        <button className="btn-secondary" onClick={onClose}>Cancelar</button>
        <button onClick={() => { onConfirm(); onClose() }} style={{ padding:'10px 20px', borderRadius:8, border:'none', background:'#ef4444', color:'white', fontFamily:'Inter', fontWeight:600, cursor:'pointer' }}>Eliminar</button>
      </div>
    </Modal>
  )
}

// ─── Action buttons ────────────────────────────────────────────────────────

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete?: () => void }) {
  return (
    <div style={{ display:'flex', gap:4 }}>
      <button onClick={onEdit} title="Editar" style={{ width:30, height:30, borderRadius:6, border:'1.5px solid #e2ebe5', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:'#2d6a4f', transition:'all 0.15s' }}><Ic.Edit /></button>
      {onDelete && <button onClick={onDelete} title="Eliminar" style={{ width:30, height:30, borderRadius:6, border:'1.5px solid #fee2e2', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:'#ef4444', transition:'all 0.15s' }}><Ic.Trash /></button>}
    </div>
  )
}

// ─── Nav ───────────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { id:'inicio', label:'Inicio', icon: Ic.Home, roles: ['admin','therapist','receptionist'] },
  { id:'agenda', label:'Agenda', icon: Ic.Calendar, roles: ['admin','therapist','receptionist'] },
  { id:'pacientes', label:'Pacientes', icon: Ic.Users, roles: ['admin','therapist','receptionist'] },
  { id:'historial', label:'Historial clínico', icon: Ic.Clipboard, roles: ['admin','therapist'] },
  { id:'pagos', label:'Pagos', icon: Ic.Card, roles: ['admin','receptionist'] },
  { id:'reportes', label:'Reportes', icon: Ic.Bar, roles: ['admin'], adminOnly: true },
  { id:'usuarios', label:'Usuarios', icon: Ic.User, roles: ['admin'], adminOnly: true },
  { id:'secuencias', label:'Secuencias', icon: Ic.List, roles: ['admin','therapist'] },
]

function Sidebar({ active, onNav, role, open }: { active: Page; onNav: (p: Page) => void; role: Role; open?: boolean }) {
  const visibleItems = NAV_ITEMS.filter(i => i.roles.includes(role))
  return (
    <aside className={`app-sidebar${open ? ' open' : ''}`} style={{ width:208, minHeight:'100vh', background:'#162d20', display:'flex', flexDirection:'column', flexShrink:0, position:'fixed', left:0, top:0, bottom:0, zIndex:100 }}>
      <div style={{ padding:'22px 20px', borderBottom:'1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <PulseLogo />
          <div>
            <div style={{ fontFamily:'Instrument Sans', fontSize:18, fontWeight:700, letterSpacing:'-0.4px' }}>
              <span style={{ color:'white' }}>foot</span><span style={{ color:'#52b788' }}>fisio</span>
            </div>
            <div style={{ fontSize:9, color:'#52b788', letterSpacing:'0.12em', textTransform:'uppercase', marginTop:1 }}>Gestión Clínica</div>
          </div>
        </div>
      </div>
      <nav style={{ padding:'16px 0', flex:1 }}>
        <div style={{ fontSize:10, color:'#3a7a5c', letterSpacing:'0.12em', textTransform:'uppercase', padding:'0 18px', marginBottom:8, fontWeight:600 }}>
          Espacio de trabajo
        </div>
        {visibleItems.map(({ id, label, icon: Icon, adminOnly }) => {
          const isActive = active === id
          return (
            <button key={id} onClick={() => onNav(id as Page)} className="nav-item"
              style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'10px 18px', background: isActive ? 'rgba(82,183,136,0.18)' : 'transparent', border:'none', cursor:'pointer', textAlign:'left', color: isActive ? '#74c69d' : '#8ab59a', fontFamily:'Inter', fontSize:13.5, fontWeight: isActive ? 600 : 400, borderLeft: isActive ? '3px solid #52b788' : '3px solid transparent' }}>
              <Icon />
              <span style={{ flex:1 }}>{label}</span>
              {adminOnly && <span style={{ color:'#f59e0b', opacity:0.85 }}><Ic.Shield /></span>}
              {isActive && <span style={{ width:6, height:6, borderRadius:'50%', background:'#52b788', flexShrink:0 }}/>}
            </button>
          )
        })}
      </nav>
      <div style={{ padding:'14px 14px', margin:'0 12px 12px', background:'rgba(82,183,136,0.1)', borderRadius:12, border:'1px solid rgba(82,183,136,0.2)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
          <div style={{ color:'#52b788' }}><Ic.Heart /></div>
          <span style={{ fontSize:13, fontWeight:600, color:'white' }}>Tu espacio de cuidado</span>
        </div>
        <div style={{ fontSize:11, color:'#74c69d', lineHeight:1.5, marginBottom:6 }}>Todo lo que necesitas para acompañar a tus pacientes.</div>
        {role === 'admin' && (
          <div style={{ display:'flex', alignItems:'center', gap:5, fontSize:10, color:'#f59e0b', letterSpacing:'0.08em', textTransform:'uppercase', fontWeight:700 }}>
            <Ic.Shield /> Modo administrador
          </div>
        )}
        {role === 'therapist' && (
          <div style={{ fontSize:10, color:'#52b788', letterSpacing:'0.08em', textTransform:'uppercase', fontWeight:600 }}>Modo terapeuta</div>
        )}
        {role === 'receptionist' && (
          <div style={{ fontSize:10, color:'#52b788', letterSpacing:'0.08em', textTransform:'uppercase', fontWeight:600 }}>Modo recepción</div>
        )}
      </div>
      <button onClick={() => onNav('configuracion')} className="nav-item"
        style={{ display:'flex', alignItems:'center', gap:10, padding:'14px 18px', width:'100%', background:'transparent', border:'none', borderTop:'1px solid rgba(255,255,255,0.08)', cursor:'pointer', color:'#8ab59a', fontFamily:'Inter', fontSize:13.5 }}>
        <Ic.Settings /><span style={{ flex:1 }}>Configuración</span><span style={{ color:'#3a7a5c' }}><Ic.Chevron /></span>
      </button>
    </aside>
  )
}

// ─── Login ─────────────────────────────────────────────────────────────────

function AccessChoice({ onSelect, onBack }: { onSelect: (role: EntryRole) => void; onBack?: () => void }) {
  const options: { role: EntryRole; title: string; description: string; action: string; icon: React.ReactNode; tone: string }[] = [
    { role:'patient', title:'Soy paciente', description:'Solicita una cita sin crear una cuenta ni iniciar sesión.', action:'Agendar mi cita', icon:<Ic.Calendar />, tone:'#d1fae5' },
    { role:'therapist', title:'Soy terapeuta', description:'Consulta tu agenda diaria y modifica tus citas asignadas.', action:'Entrar como terapeuta', icon:<Ic.Activity />, tone:'#dbeafe' },
    { role:'receptionist', title:'Soy recepcionista', description:'Agenda citas usando los datos existentes de los pacientes.', action:'Entrar a recepción', icon:<Ic.Users />, tone:'#fef3c7' },
    { role:'admin', title:'Soy administrador', description:'Accede a todas las áreas, usuarios, reportes y configuración.', action:'Entrar como administrador', icon:<Ic.Shield />, tone:'#ede9fe' },
  ]
  return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(145deg, #edf4ef 0%, #f8faf8 55%, #e5f0e9 100%)', padding:'40px clamp(24px, 6vw, 80px)', display:'flex', alignItems:'center' }}>
      <div style={{ width:'100%', maxWidth:1080, margin:'0 auto' }}>
        <div className="access-top" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:48 }}>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <PulseLogo />
            <div>
              <div style={{ fontFamily:'Instrument Sans', fontSize:22, fontWeight:700, color:'#162d20' }}><span>foot</span><span style={{ color:'#2d6a4f' }}>fisio</span></div>
              <div style={{ fontSize:10, color:'#6b8c78', letterSpacing:'0.12em', textTransform:'uppercase' }}>Gestión clínica</div>
            </div>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:16}}><div style={{ fontSize:13, color:'#6b8c78' }}>Clínica FootFisio</div>{onBack && <button className="btn-secondary" onClick={onBack}>Volver a la web</button>}</div>
        </div>
        <div style={{ maxWidth:620, marginBottom:36 }}>
          <div style={{ color:'#2d6a4f', fontSize:11, fontWeight:700, letterSpacing:'0.14em', textTransform:'uppercase', marginBottom:12 }}>Bienvenido</div>
          <h1 className="access-title" style={{ color:'#162d20', fontSize:38, lineHeight:1.15, letterSpacing:'-1px', margin:'0 0 12px' }}>¿Cómo quieres acceder?</h1>
          <p style={{ color:'#6b8c78', fontSize:15, lineHeight:1.7, margin:0 }}>Selecciona tu perfil para mostrarte únicamente las herramientas que necesitas.</p>
        </div>
        <div className="access-grid" style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0, 1fr))', gap:18 }}>
          {options.map(option => (
            <button key={option.role} onClick={() => onSelect(option.role)} className="access-card"
              style={{ background:'white', border:'1px solid #e2ebe5', borderRadius:16, padding:24, textAlign:'left', cursor:'pointer', display:'flex', alignItems:'center', gap:18, fontFamily:'Inter', boxShadow:'0 8px 30px rgba(22,45,32,0.05)' }}>
              <span style={{ width:50, height:50, borderRadius:14, background:option.tone, color:'#2d6a4f', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{option.icon}</span>
              <span style={{ flex:1 }}>
                <span style={{ display:'block', fontFamily:'Instrument Sans', fontSize:18, fontWeight:700, color:'#162d20', marginBottom:5 }}>{option.title}</span>
                <span style={{ display:'block', color:'#6b8c78', fontSize:13, lineHeight:1.5, marginBottom:12 }}>{option.description}</span>
                <span style={{ color:'#2d6a4f', fontSize:13, fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>{option.action} <Ic.Arrow /></span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function ForgotPasswordPage({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setMessage(''); setError('')
    try {
      const response = await fetch('/api/auth/forgot-password', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ email }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'No se pudo enviar la solicitud.')
      setMessage('Si el correo pertenece a una cuenta activa, recibirás un enlace para recuperar tu contraseña. Revisa también la carpeta de spam.')
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo procesar la solicitud.') }
    finally { setLoading(false) }
  }
  return <div style={{ width:'100%', maxWidth:400 }}>
    <button onClick={onBack} style={{ background:'none', border:0, padding:0, marginBottom:26, color:'#2d6a4f', cursor:'pointer', fontWeight:600 }}>← Volver al inicio de sesión</button>
    <h2 style={{ fontFamily:'Instrument Sans', fontSize:26, color:'#162d20', margin:'0 0 8px' }}>Recuperar contraseña</h2>
    <p style={{ color:'#6b8c78', fontSize:14, lineHeight:1.6, margin:'0 0 24px' }}>Escribe el correo asociado a tu cuenta de FootFisio. Te enviaremos un enlace para crear una contraseña nueva.</p>
    {message && <p role="status" style={{ background:'#d1fae5', color:'#065f46', padding:12, borderRadius:8, fontSize:13, lineHeight:1.5 }}>{message}</p>}
    {error && <p role="alert" style={{ background:'#fee2e2', color:'#991b1b', padding:12, borderRadius:8, fontSize:13 }}>{error}</p>}
    <form onSubmit={submit} style={{ display:'flex', flexDirection:'column', gap:16 }}>
      <div><label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Correo electrónico</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="correo@footfisio.com" autoComplete="email" required /></div>
      <button className="btn-primary" type="submit" disabled={loading} style={{ padding:13 }}>{loading ? 'Enviando…' : 'Enviar enlace de recuperación'}</button>
    </form>
  </div>
}

function ResetPasswordPage({ token }: { token: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setMessage('')
    if (password !== confirm) { setError('Las contraseñas no coinciden.'); return }
    if (password.length < 12) { setError('La contraseña debe tener al menos 12 caracteres.'); return }
    setLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ token, password }) })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'No se pudo cambiar la contraseña.')
      setMessage(body.message || 'Contraseña actualizada.'); setDone(true)
      window.history.replaceState({}, '', window.location.pathname)
    } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.') }
    finally { setLoading(false) }
  }
  return <div style={{ minHeight:'100vh', display:'grid', placeItems:'center', padding:24, background:'#f0f4f1' }}>
    <div style={{ width:'100%', maxWidth:440, background:'#fff', borderRadius:18, padding:32, boxShadow:'0 12px 40px #162d2018' }}>
      <div style={{ fontFamily:'Instrument Sans', fontSize:26, fontWeight:700, color:'#162d20', marginBottom:20 }}>foot<span style={{color:'#2d6a4f'}}>fisio</span></div>
      <h2 style={{ color:'#162d20', margin:'0 0 8px', fontSize:24 }}>Crear nueva contraseña</h2>
      <p style={{ color:'#6b8c78', fontSize:14, lineHeight:1.6, margin:'0 0 22px' }}>La nueva contraseña debe tener al menos 12 caracteres.</p>
      {message && <p role="status" style={{ background:'#d1fae5', color:'#065f46', padding:12, borderRadius:8, fontSize:13 }}>{message}</p>}
      {error && <p role="alert" style={{ background:'#fee2e2', color:'#991b1b', padding:12, borderRadius:8, fontSize:13 }}>{error}</p>}
      {!done ? <form onSubmit={submit} style={{ display:'grid', gap:14 }}>
        <div><label style={{display:'block',fontSize:13,fontWeight:600,marginBottom:6}}>Nueva contraseña</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={200} autoComplete="new-password" required /></div>
        <div><label style={{display:'block',fontSize:13,fontWeight:600,marginBottom:6}}>Confirmar contraseña</label><input type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={12} maxLength={200} autoComplete="new-password" required /></div>
        <button className="btn-primary" type="submit" disabled={loading} style={{padding:13}}>{loading ? 'Guardando…' : 'Guardar nueva contraseña'}</button>
      </form> : <a href="/" className="btn-primary" style={{display:'block',textAlign:'center',padding:13,textDecoration:'none'}}>Volver al inicio de sesión</a>}
    </div>
  </div>
}

function LoginPage({ role, onLogin, onBack }: { role: Role; onLogin: (name: string, role: Role, email: string) => void; onBack: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [state, setState] = useState<LoginState>('idle')
  const [attempts, setAttempts] = useState(0)
  const [loading, setLoading] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading || state === 'locked') return
    setLoading(true)
    setState('idle')
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin', body: JSON.stringify({ email, password, role }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAttempts(a => a + 1)
        setState(response.status >= 500 ? 'unavailable' : (attempts + 1 >= 5 ? 'locked' : 'wrong-password'))
        return
      }
      setState('success')
      window.setTimeout(() => onLogin(body.user.name, body.user.role, body.user.email), 350)
    } catch {
      setState('unavailable')
    } finally { setLoading(false) }
  }

  const MSGS: Record<LoginState, { type: 'success'|'error'|'warning'|null; title: string; sub: string }> = {
    idle: { type:null, title:'', sub:'' },
    success: { type:'success', title:'¡Acceso exitoso!', sub:'Credenciales verificadas. Redirigiendo a tu panel...' },
    'wrong-password': { type:'error', title:'No se pudo iniciar sesión', sub:`Verifica tus credenciales. Intentos realizados: ${attempts} de 5.` },
    'user-not-found': { type:'error', title:'Usuario no encontrado', sub:'No existe ninguna cuenta con ese correo electrónico.' },
    locked: { type:'warning', title:'Demasiados intentos', sub:'Se detuvo el acceso desde este formulario. Espera y contacta al administrador si necesitas ayuda.' },
    unavailable: { type:'warning', title:'Autenticación no configurada', sub:'El acceso seguro del servidor aún no está configurado. No se permite iniciar sesión con cuentas de demostración en producción.' },
  }
  const msg = MSGS[state]
  const roleInfo = {
    admin: { label:'Administrador' },
    therapist: { label:'Terapeuta' },
    receptionist: { label:'Recepción' },
  }[role]

  return (
    <div className="login-split" style={{ minHeight:'100vh', display:'flex', background:'linear-gradient(135deg, #162d20 0%, #1a3d2b 60%, #0d1f15 100%)' }}>
      <div className="login-hero" style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', padding:'60px', color:'white', position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', inset:0, opacity:0.06, backgroundImage:'radial-gradient(circle at 20% 50%, #52b788 0%, transparent 55%), radial-gradient(circle at 80% 20%, #74c69d 0%, transparent 40%)' }}/>
        <div style={{ position:'relative' }}>
          <div style={{ display:'flex', alignItems:'center', gap:14, marginBottom:56 }}>
            <PulseLogo />
            <div>
              <div style={{ fontFamily:'Instrument Sans', fontSize:22, fontWeight:700, letterSpacing:'-0.5px' }}><span style={{ color:'white' }}>foot</span><span style={{ color:'#52b788' }}>fisio</span></div>
              <div style={{ fontSize:11, color:'#74c69d', letterSpacing:'0.12em', textTransform:'uppercase', marginTop:1 }}>Gestión Clínica</div>
            </div>
          </div>
          <h1 className="login-h1" style={{ fontFamily:'Instrument Sans', fontSize:42, fontWeight:700, lineHeight:1.15, marginBottom:18, letterSpacing:'-1px' }}>
            Cada paso cuenta<br /><span style={{ color:'#52b788' }}>en su recuperación.</span>
          </h1>
          <p style={{ fontSize:16, lineHeight:1.7, color:'#b7e4c7', maxWidth:380, margin:'0 0 56px' }}>
            Organiza tus citas, acompaña a tus pacientes y dedica más tiempo a lo que realmente importa.
          </p>
          <div className="login-stats" style={{ display:'flex', gap:48 }}>
            {[{ n:'24/7', l:'Acceso seguro' },{ n:'3', l:'Perfiles de acceso' },{ n:'1', l:'Panel integrado' }].map(s => (
              <div key={s.n}>
                <div style={{ fontFamily:'Instrument Sans', fontSize:28, fontWeight:700, color:'#52b788' }}>{s.n}</div>
                <div style={{ fontSize:13, color:'#74c69d', marginTop:2 }}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="login-form-side" style={{ width:'min(460px,100%)', display:'flex', alignItems:'center', justifyContent:'center', padding:'40px 32px', background:'#f0f4f1' }}>
        <div style={{ width:'100%', maxWidth:400 }}>
          {forgotOpen ? <ForgotPasswordPage onBack={() => setForgotOpen(false)} /> : <>
          <button onClick={onBack} style={{ display:'flex', alignItems:'center', gap:7, background:'none', border:'none', padding:0, marginBottom:26, color:'#6b8c78', cursor:'pointer', fontFamily:'Inter', fontSize:13, fontWeight:600 }}>
            <span style={{ display:'flex', transform:'rotate(180deg)' }}><Ic.Arrow /></span> Cambiar tipo de acceso
          </button>
          <h2 style={{ fontFamily:'Instrument Sans', fontSize:26, fontWeight:700, color:'#162d20', marginBottom:4, letterSpacing:'-0.5px' }}>Acceso de {roleInfo.label.toLowerCase()}</h2>
          <p style={{ fontSize:14, color:'#6b8c78', marginBottom:28 }}>Introduce tus credenciales para continuar</p>
          <p style={{ fontSize:12, color:'#6b8c78', background:'#e8f5ee', borderRadius:8, padding:'10px 12px', margin:'0 0 16px' }}>Acceso protegido. Tus credenciales se verifican en el servidor.</p>
          {state !== 'idle' && (
            <div style={{ padding:'14px 16px', borderRadius:10, marginBottom:20, display:'flex', alignItems:'flex-start', gap:12, background: msg.type==='success'?'#d1fae5':msg.type==='error'?'#fee2e2':'#fef3c7', border:`1.5px solid ${msg.type==='success'?'#6ee7b7':msg.type==='error'?'#fca5a5':'#fde68a'}` }}>
              <div style={{ width:26, height:26, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, background: msg.type==='success'?'#10b981':msg.type==='error'?'#ef4444':'#f59e0b', color:'white', marginTop:1 }}>
                {msg.type==='success' ? <Ic.Check /> : <Ic.X />}
              </div>
              <div>
                <div style={{ fontWeight:600, fontSize:14, color: msg.type==='success'?'#065f46':msg.type==='error'?'#991b1b':'#92400e' }}>{msg.title}</div>
                <div style={{ fontSize:13, marginTop:3, color: msg.type==='success'?'#047857':msg.type==='error'?'#b91c1c':'#b45309' }}>{msg.sub}</div>
              </div>
            </div>
          )}
          <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:16 }}>
            <div>
              <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Correo electrónico</label>
              <div style={{ position:'relative' }}>
                <div style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#9ca3af' }}><Ic.Mail /></div>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="correo@footfisio.com" style={{ paddingLeft:40 }} disabled={state==='locked'||state==='success'||loading} autoComplete="username" required />
              </div>
            </div>
            <div>
              <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Contraseña</label>
              <div style={{ position:'relative' }}>
                <div style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#9ca3af' }}><Ic.Lock /></div>
                <input type={showPw?'text':'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={{ paddingLeft:40, paddingRight:44 }} disabled={state==='locked'||state==='success'||loading} autoComplete="current-password" required />
                <button type="button" onClick={() => setShowPw(p=>!p)} style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'#9ca3af', padding:0 }}>
                  {showPw ? <Ic.EyeOff /> : <Ic.Eye />}
                </button>
              </div>
            </div>
            <div style={{ display:'flex', justifyContent:'flex-end', marginTop:-8 }}>
              <button type="button" onClick={() => setForgotOpen(true)} style={{ background:'none', border:0, padding:0, color:'#2d6a4f', cursor:'pointer', fontSize:13, fontWeight:600 }}>¿Olvidaste tu contraseña?</button>
            </div>
              <button type="submit" className="btn-primary" disabled={loading||state==='locked'||state==='success'} style={{ padding:'13px', fontSize:15, fontWeight:600, opacity:loading?0.7:1 }}>
              {loading ? 'Verificando...' : state==='success' ? '¡Acceso concedido!' : 'Entrar'}
            </button>
          </form>
          <p style={{ textAlign:'center', marginTop:24, fontSize:13, color:'#6b8c78' }}>
            ¿Problemas? <button
              type="button"
              onClick={() => setContactOpen(true)}
              style={{ background:'none', border:'none', padding:0, color:'#2d6a4f', cursor:'pointer', fontWeight:600, fontFamily:'inherit', fontSize:'inherit' }}
            >
              Contacta al administrador
            </button>
          </p>

          {contactOpen && (
            <Modal title="Contactar al administrador" onClose={() => setContactOpen(false)}>
              <p style={{ color:'#6b8c78', fontSize:14, lineHeight:1.6, margin:'0 0 18px' }}>
                Si tienes problemas para ingresar o necesitas ayuda con tu cuenta, comunícate con el administrador de FootFisio.
              </p>
              <div style={{ padding:14, background:'#e8f5ee', borderRadius:10, marginBottom:12 }}>
                <div style={{ fontSize:12, color:'#6b8c78', marginBottom:4 }}>Correo de soporte</div>
                <strong style={{ color:'#162d20' }}>admin@footfisio.com</strong>
                <a href="mailto:admin@footfisio.com?subject=Ayuda%20con%20el%20acceso%20a%20FootFisio"
                  style={{ display:'block', marginTop:10, color:'#2d6a4f', fontWeight:600, textDecoration:'none' }}>
                  Enviar correo de ayuda ↗
                </a>
              </div>
              <div style={{ padding:14, background:'#e8f5ee', borderRadius:10, marginBottom:20 }}>
                <div style={{ fontSize:12, color:'#6b8c78', marginBottom:4 }}>Teléfono</div>
                <strong style={{ color:'#162d20' }}>+51 944 400 500</strong>
                <a href="tel:+51944400500"
                  style={{ display:'block', marginTop:10, color:'#2d6a4f', fontWeight:600, textDecoration:'none' }}>
                  Llamar al administrador ↗
                </a>
              </div>
              <div style={{ display:'flex', justifyContent:'flex-end' }}>
                <button className="btn-primary" onClick={() => setContactOpen(false)} style={{ padding:'10px 20px' }}>
                  Cerrar
                </button>
              </div>
            </Modal>
          )}
          </>}
        </div>
      </div>
    </div>
  )
}

// ─── Pantalla de bloqueo ────────────────────────────────────────────────────
const MAX_LOCK_ATTEMPTS = 3
const INACTIVITY_LOCK_MS = 10 * 60 * 1000 // 10 minutos

function LockScreen({ userName, userEmail, userRole, onUnlock, onLogout }: { userName: string; userEmail: string; userRole: Role; onUnlock: () => void; onLogout: () => void }) {
  const [email, setEmail] = useState(userEmail)
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [loading, setLoading] = useState(false)
  const roleLabel = { admin: 'Administrador', therapist: 'Terapeuta', receptionist: 'Recepción' }[userRole]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError('')
    try {
      const response = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, credentials:'same-origin', body:JSON.stringify({ email, password, role:userRole }) })
      const body = await response.json().catch(() => ({}))
      if (response.ok && body.user?.email === userEmail) { onUnlock(); return }
      const na = attempts + 1; setAttempts(na)
      if (na >= MAX_LOCK_ATTEMPTS) { onLogout(); return }
      setError(`Credenciales incorrectas. Te quedan ${MAX_LOCK_ATTEMPTS - na} intentos.`); setPassword('')
    } catch { setError('No se pudo contactar con el servidor. Inténtalo nuevamente.') }
    finally { setLoading(false) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Sesión bloqueada" style={{ position:'fixed', inset:0, zIndex:10000, display:'flex', alignItems:'center', justifyContent:'center', padding:24, background:'linear-gradient(135deg, #162d20 0%, #1a3d2b 60%, #0d1f15 100%)' }}>
      <div style={{ width:'100%', maxWidth:400, background:'#f0f4f1', borderRadius:16, padding:'32px 28px', boxShadow:'0 20px 60px rgba(0,0,0,0.35)' }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center', marginBottom:22 }}>
          <div style={{ width:54, height:54, borderRadius:'50%', background:'#2d6a4f', color:'white', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:14, transform:'scale(1.3)' }}><Ic.Lock /></div>
          <h2 style={{ fontFamily:'Instrument Sans', fontSize:24, fontWeight:700, color:'#162d20', margin:'8px 0 4px', letterSpacing:'-0.5px' }}>Sesión bloqueada</h2>
          <p style={{ fontSize:13, color:'#6b8c78', margin:0, lineHeight:1.6 }}>{roleLabel} · <strong style={{ color:'#162d20' }}>{userName}</strong><br />Introduce tu usuario y contraseña para continuar.</p>
        </div>
        {error && <p role="alert" style={{ color:'#b91c1c', background:'#fee2e2', padding:'10px 14px', borderRadius:8, margin:'0 0 16px', fontSize:13 }}>{error}</p>}
        <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div>
            <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Correo electrónico</label>
            <div style={{ position:'relative' }}>
              <div style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#9ca3af' }}><Ic.Mail /></div>
              <input type="email" value={email} readOnly placeholder="correo@footfisio.com" style={{ paddingLeft:40, opacity:0.8 }} autoComplete="username" autoFocus required />
            </div>
          </div>
          <div>
            <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Contraseña</label>
            <div style={{ position:'relative' }}>
              <div style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#9ca3af' }}><Ic.Lock /></div>
              <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={{ paddingLeft:40, paddingRight:44 }} autoComplete="off" required />
              <button type="button" onClick={() => setShowPw(v => !v)} aria-label="Mostrar u ocultar contraseña" style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'#9ca3af', padding:0 }}>
                {showPw ? <Ic.EyeOff /> : <Ic.Eye />}
              </button>
            </div>
          </div>
          <button type="submit" className="btn-primary" disabled={loading} style={{ padding:13, fontSize:15, fontWeight:600, opacity:loading ? 0.7 : 1 }}>
            {loading ? 'Verificando...' : 'Desbloquear'}
          </button>
        </form>
        <p style={{ textAlign:'center', marginTop:18, marginBottom:0, fontSize:13 }}>
          <span onClick={onLogout} style={{ color:'#2d6a4f', cursor:'pointer', fontWeight:500 }}>Cerrar sesión</span>
        </p>
      </div>
    </div>
  )
}

// ─── Sitio público de la clínica ────────────────────────────────────────────
function LandingPage({ onBook, onStaff, onRole }: { onBook: () => void; onStaff: () => void; onRole: (role: Role) => void }) {
  const services = [
    { n:'Fisioterapia traumatológica', d:'Acompañamiento en lesiones musculares, articulares y recuperación postoperatoria.', img:'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=900&auto=format&fit=crop' },
    { n:'Rehabilitación deportiva', d:'Recuperación progresiva para volver a entrenar y practicar deporte con seguridad.', img:'https://images.unsplash.com/photo-1538805060514-97d9cc17730c?w=900&auto=format&fit=crop' },
    { n:'Terapia manual', d:'Técnicas manuales y ejercicio terapéutico según la valoración de cada paciente.', img:'https://images.unsplash.com/photo-1519823551278-64ac92734fb1?w=900&auto=format&fit=crop' },
    { n:'Reeducación postural', d:'Trabajo de movilidad, control corporal y hábitos para mejorar la función diaria.', img:'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=900&auto=format&fit=crop' },
  ]
  const [menu,setMenu] = useState(false)
  const [publicSpecialists,setPublicSpecialists] = useState<{name:string;specialty:string}[]>([])
  useEffect(() => {
    let active = true
    fetch('/api/public/specialists').then(response => response.ok ? response.json() : Promise.reject()).then(body => { if (active && Array.isArray(body.data)) setPublicSpecialists(body.data) }).catch(() => {})
    return () => { active = false }
  }, [])
  const staffRoles: { role: Role; label: string }[] = [{ role:'receptionist', label:'Recepcionista' }, { role:'therapist', label:'Terapeuta' }, { role:'admin', label:'Administrador' }]
  return <div className="public-site">
    <div className="role-bar">
      <div className="role-bar-inner">
        <button className="role-patient" onClick={onBook}><Ic.Calendar /> Soy paciente <small>Pide tu cita, sin iniciar sesión</small></button>
        <nav className="role-staff" aria-label="Acceso del personal de la clínica">
          <span>Personal de la clínica</span>
          {staffRoles.map(item => <button key={item.role} onClick={() => onRole(item.role)}>{item.label}</button>)}
        </nav>
      </div>
    </div>
    <header className="public-header"><a className="brand" href="#inicio"><PulseLogo/><span>foot<span>fisio</span><small>CLÍNICA DE FISIOTERAPIA</small></span></a>
      <button className="mobile-menu" onClick={()=>setMenu(v=>!v)} aria-label="Abrir menú">☰</button>
      <nav className={menu?'open':''}><a href="#servicios" onClick={()=>setMenu(false)}>Servicios</a><a href="#nosotros" onClick={()=>setMenu(false)}>Nosotros</a><a href="#equipo" onClick={()=>setMenu(false)}>Especialistas</a><a href="#contacto" onClick={()=>setMenu(false)}>Contacto</a><button className="btn-primary" onClick={onBook}>Reservar cita</button></nav>
    </header>
    <section id="inicio" className="hero-public"><div className="hero-copy"><span className="eyebrow">MOVIMIENTO · BIENESTAR · RECUPERACIÓN</span><h1>Vuelve a moverte.<br/><em>Vuelve a sentirte bien.</em></h1><p>En FootFisio te acompañamos con atención fisioterapéutica personalizada, objetivos claros y un plan de recuperación adaptado a ti.</p><div className="hero-actions"><button className="btn-primary" onClick={onBook}>Reserva tu valoración <Ic.Arrow/></button><a href="#servicios">Conoce nuestros servicios</a></div><div className="hero-trust"><span>✓ Atención personalizada</span><span>✓ Plan según tu valoración</span><span>✓ Seguimiento de evolución</span></div></div><div className="hero-photo"><img src="https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=1200&auto=format&fit=crop" alt="Atención de fisioterapia en clínica"/><div className="photo-note"><strong>Tu recuperación importa</strong><span>Un paso a la vez, contigo en cada etapa.</span></div></div></section>
    <section className="intro-strip"><div><strong>Atención centrada en la persona</strong><span>Escuchamos tus necesidades y construimos contigo el camino de recuperación.</span></div><div><strong>Objetivos claros</strong><span>Seguimiento de avances y adaptación del tratamiento.</span></div><div><strong>Movimiento con confianza</strong><span>Educación y ejercicio terapéutico para tu día a día.</span></div></section>
    <section id="servicios" className="public-section"><div className="section-heading"><span className="eyebrow">NUESTROS SERVICIOS</span><h2>Tratamientos pensados para <em>tu bienestar</em></h2><p>Conoce algunas de las áreas de atención. El tratamiento adecuado se determina después de una evaluación profesional.</p></div><div className="service-grid">{services.map((x)=><article className="service-card" key={x.n}><img src={x.img} alt=""/><div><h3>{x.n}</h3><p>{x.d}</p><button onClick={onBook}>Solicitar valoración <Ic.Arrow/></button></div></article>)}</div></section>
    <section id="nosotros" className="about-section"><div className="about-image"><img src="https://images.unsplash.com/photo-1581056771107-24ca5f033842?w=1000&auto=format&fit=crop" alt="Espacio de atención terapéutica"/></div><div><span className="eyebrow">SOBRE FOOTFISIO</span><h2>Tu proceso, acompañado con <em>cercanía y profesionalismo.</em></h2><p>Creemos que cada persona necesita una atención diferente. Por eso, el proceso comienza escuchándote y conociendo tus objetivos, para luego plantear un plan terapéutico acorde con tu evaluación.</p><ul><li>Valoración individual antes de iniciar el tratamiento.</li><li>Objetivos y recomendaciones explicados con claridad.</li><li>Revisión de la evolución durante las sesiones.</li></ul><button className="btn-primary" onClick={onBook}>Agenda una valoración</button></div></section>
    <section id="equipo" className="public-section team-section"><div className="section-heading"><span className="eyebrow">NUESTRO EQUIPO</span><h2>Profesionales que te <em>acompañan</em></h2><p>Conoce al equipo de atención de FootFisio. Los perfiles y horarios definitivos se administran desde el sistema interno.</p></div><div className="team-grid">{publicSpecialists.length ? publicSpecialists.map((person,index)=><article key={person.name}><div className={index%2?'team-avatar blue':'team-avatar'}>{getInitials(person.name)}</div><h3>{person.name}</h3><span>Fisioterapeuta</span><p>{person.specialty || 'Atención fisioterapéutica personalizada.'}</p></article>) : <p>El equipo profesional se mostrará aquí cuando se configuren los especialistas activos de la clínica.</p>}</div></section>
    <section className="cta-public"><div><span className="eyebrow">EMPIEZA HOY</span><h2>Da el primer paso hacia tu recuperación.</h2><p>Solicita una valoración y nuestro equipo se pondrá en contacto contigo para coordinar tu atención.</p></div><button onClick={onBook}>Solicitar una cita <Ic.Arrow/></button></section>
    <footer id="contacto" className="public-footer"><div className="footer-brand"><a className="brand" href="#inicio"><PulseLogo/><span>foot<span>fisio</span><small>CLÍNICA DE FISIOTERAPIA</small></span></a><p>Atención fisioterapéutica y rehabilitación centrada en cada persona.</p></div><div><h4>Explora</h4><a href="#servicios">Servicios</a><a href="#nosotros">Nosotros</a><a href="#equipo">Especialistas</a></div><div><h4>Contacto</h4><span>Teléfono: +51 903 441 913</span><span>Correo: configurar correo de contacto</span><span>Dirección: Ca. Schell 381, Miraflores 15046</span></div><div><h4>Atención</h4><span>Los horarios se confirman al solicitar la cita.</span><button className="footer-link" onClick={onBook}>Reservar una cita</button><button className="footer-link" onClick={onStaff}>Acceso del personal</button></div><div className="copyright">© {new Date().getFullYear()} FootFisio. Información de demostración: completa los datos reales de contacto antes de publicar.</div></footer>
  </div>
}

// ─── Public booking ────────────────────────────────────────────────────────

const CLINIC_PHONE = '+51 903 441 913'
const CLINIC_TEL = 'tel:+51903441913'
const CLINIC_WHATSAPP = 'https://wa.me/51903441913'
type Slot = { time: string; available: boolean }
type BookingResult = { emailSent: boolean; appointmentId?: number; specialist?: string }
const limaToday = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
// Compara nombres de especialistas ignorando "Dr./Dra.", tildes y mayúsculas ("Dra. Elena Ruiz" = "Elena Ruiz").
const normDoctor = (n: string) => (n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*dra?\.?\s+/i, '').replace(/\s+/g, ' ').trim().toLowerCase()
const sameDoctor = (a: string, b: string) => normDoctor(a) !== '' && normDoctor(a) === normDoctor(b)
// "Por cerrar": cita confirmada cuya hora ya terminó y nadie marcó como Atendida o No asistió.
// No se guarda: se calcula, así no hay nada que sincronizar ni que se desactualice.
const porCerrar = (a: { status: string; date?: string; time: string; duration: string }, ahora: Date = new Date()) => {
  if (a.status !== 'Confirmada') return false
  const [h, m] = (a.time || '00:00').split(':').map(Number)
  const minutos = (h || 0) * 60 + (m || 0) + (parseInt(a.duration) || 50)
  const finComoLima = Date.parse(`${a.date || limaToday()}T00:00:00Z`) + minutos * 60000   // hora de Lima escrita como UTC
  return finComoLima <= ahora.getTime() - 5 * 3600 * 1000
}
const estadoVisible = (a: Appointment) => porCerrar(a) ? 'Por cerrar' : a.status
const MESES_CORTOS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
// Descarga un CSV que Excel abre bien (UTF-8). Los textos que empiezan con = + - @ se neutralizan
// para que nadie pueda colar fórmulas desde el formulario público de citas.
const descargarCSV = (nombre: string, filas: (string | number)[][]) => {
  const esc = (v: string | number) => {
    let t = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const csv = '\uFEFF' + filas.map(f => f.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type:'text/csv;charset=utf-8' }))
  const enlace = document.createElement('a')
  enlace.href = url; enlace.download = nombre
  document.body.appendChild(enlace); enlace.click(); enlace.remove()
  URL.revokeObjectURL(url)
}
const isSunday = (date: string) => new Date(`${date}T12:00:00-05:00`).getUTCDay() === 0
const icsEscape = (text: string) => text.replace(/[\\;,]/g, m => `\\${m}`)
function downloadCalendar(date: string, time: string, specialist: string, treatment: string) {
  const start = new Date(`${date}T${time}:00-05:00`)
  const end = new Date(start.getTime() + 50 * 60 * 1000)
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FootFisio//Solicitud de cita//ES', 'BEGIN:VEVENT',
    `UID:${stamp(start)}-${Math.random().toString(36).slice(2)}@footfisio`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${icsEscape('Cita en FootFisio (pendiente de confirmar)')}`, `DESCRIPTION:${icsEscape(`${treatment}${specialist ? ` con ${specialist}` : ''}. Recepción te confirmará la cita.`)}`,
    'LOCATION:Ca. Schell 381\\, Miraflores', 'END:VEVENT', 'END:VCALENDAR']
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = 'cita-footfisio.ics'; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PublicBooking({ onBack, onBook }: { onBack: () => void; onBook: (appointment: Appointment) => Promise<BookingResult> }) {
  const today = limaToday()
  const [result, setResult] = useState<BookingResult | null>(null)
  const [form, setForm] = useState({
    patient:'', phone:'', email:'', dni:'', treatment:'Valoración inicial', doctor:'', date:today, time:'',
  })
  const [privacyAccepted,setPrivacyAccepted] = useState(false)
  const [touched,setTouched] = useState<Record<string, boolean>>({})
  const [submitted,setSubmitted] = useState(false)
  const [specialists,setSpecialists] = useState<string[]>([])
  const [specialistsLoading,setSpecialistsLoading] = useState(true)
  const [askDni,setAskDni] = useState(false)
  const [slots,setSlots] = useState<Slot[]>([])
  const [slotsLoading,setSlotsLoading] = useState(false)
  const [slotsError,setSlotsError] = useState('')
  const [slotsVersion,setSlotsVersion] = useState(0)
  const [error,setError] = useState('')
  const [submitting,setSubmitting] = useState(false)
  useEffect(() => {
    let active = true
    fetch('/api/public/specialists').then(async response => {
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'No se pudieron cargar los especialistas.')
      return body
    }).then(body => {
      if (!active) return
      setSpecialists(Array.isArray(body.data) ? body.data.map((item: { name: string }) => item.name).filter(Boolean) : [])
      setAskDni(body.askDni === true)
    }).catch(() => { if (active) setError('No se pudo cargar el equipo profesional. Inténtalo más tarde o llámanos.') })
      .finally(() => { if (active) setSpecialistsLoading(false) })
    return () => { active = false }
  }, [])
  // Horas libres según fecha y especialista ("sin preferencia" = cualquiera con hueco).
  useEffect(() => {
    if (!form.date || form.date < today || isSunday(form.date)) { setSlots([]); setSlotsError(''); return }
    let active = true
    setSlotsLoading(true); setSlotsError('')
    fetch(`/api/public/availability?date=${encodeURIComponent(form.date)}&specialist=${encodeURIComponent(form.doctor)}`).then(async response => {
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'No se pudo consultar la disponibilidad.')
      return Array.isArray(body.data) ? body.data as Slot[] : []
    }).then(list => {
      if (!active) return
      setSlots(list)
      setForm(current => list.some(slot => slot.time === current.time && slot.available) ? current : { ...current, time:'' })
    }).catch(cause => { if (active) { setSlots([]); setSlotsError(cause instanceof Error ? cause.message : 'No se pudo consultar la disponibilidad.') } })
      .finally(() => { if (active) setSlotsLoading(false) })
    return () => { active = false }
  }, [form.date, form.doctor, slotsVersion, today])
  const set = (key: string, value: string) => setForm(current => ({ ...current, [key]: value }))
  const touch = (key: string) => setTouched(current => ({ ...current, [key]: true }))
  const errors: Record<string, string> = {}
  if (form.patient.trim().split(/\s+/).filter(Boolean).length < 2) errors.patient = 'Escribe tu nombre y apellidos.'
  if (!/^9\d{8}$/.test(form.phone)) errors.phone = form.phone.length === 9 ? 'El celular debe empezar con 9.' : 'Ingresa tu celular de 9 dígitos.'
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Revisa el correo o déjalo en blanco.'
  if (askDni && form.dni && !/^\d{8}$/.test(form.dni)) errors.dni = 'El DNI tiene 8 dígitos.'
  if (!form.date) errors.date = 'Elige una fecha.'
  else if (form.date < today) errors.date = 'Elige hoy o una fecha futura.'
  else if (isSunday(form.date)) errors.date = 'No atendemos los domingos. Elige otro día.'
  if (!form.time) errors.time = 'Elige una hora disponible.'
  if (!privacyAccepted) errors.privacy = 'Debes aceptar para poder enviar la solicitud.'
  const show = (key: string) => (touched[key] || submitted) ? errors[key] : undefined
  const invalid = (key: string) => show(key) ? { borderColor:'#dc2626' } : undefined
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(''); setSubmitted(true)
    const first = ['patient','phone','email','dni','date','time','privacy'].find(key => errors[key])
    if (first) { document.getElementById(`bk-${first}`)?.focus(); document.getElementById(`bk-${first}`)?.scrollIntoView({ block:'center', behavior:'smooth' }); return }
    setSubmitting(true)
    const id = ++nextId
    const website = (event.currentTarget.elements.namedItem('website') as HTMLInputElement | null)?.value || ''
    try {
      const outcome = await onBook({
        id, date:form.date, time:form.time, duration:'50 min', patient:form.patient.trim(),
        email:form.email.trim(), phone:formatoCelular(form.phone), initials:getInitials(form.patient),
        color:AVATAR_COLORS[id % AVATAR_COLORS.length], treatment:form.treatment,
        doctor:form.doctor, status:'En espera', privacyAccepted, website, dni:form.dni,
      })
      setResult(outcome)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo enviar la solicitud. Inténtalo nuevamente.')
      setSlotsVersion(v => v + 1) // por si el horario se ocupó mientras llenabas el formulario
    } finally { setSubmitting(false) }
  }
  const noSpecialists = !specialistsLoading && specialists.length === 0
  const sent = result !== null
  const assigned = result?.specialist || form.doctor

  return (
    <div className="booking-split" style={{ minHeight:'100vh', background:'#f0f4f1', display:'grid', gridTemplateColumns:'minmax(300px, 0.9fr) minmax(480px, 1.1fr)' }}>
      <div style={{ background:'linear-gradient(145deg, #162d20 0%, #24563e 100%)', color:'white', padding:'48px clamp(32px, 6vw, 80px)', display:'flex', flexDirection:'column', justifyContent:'space-between', position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', width:360, height:360, borderRadius:'50%', background:'rgba(82,183,136,0.12)', right:-120, bottom:-100 }} />
        <div style={{ position:'relative' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <PulseLogo />
            <div>
              <div style={{ fontFamily:'Instrument Sans', fontSize:21, fontWeight:700 }}><span>foot</span><span style={{ color:'#52b788' }}>fisio</span></div>
              <div style={{ fontSize:10, color:'#74c69d', letterSpacing:'0.12em', textTransform:'uppercase' }}>Gestión clínica</div>
            </div>
          </div>
        </div>
        <div style={{ position:'relative', maxWidth:440 }}>
          <div style={{ fontSize:11, color:'#74c69d', letterSpacing:'0.14em', textTransform:'uppercase', fontWeight:700, marginBottom:16 }}>Solicitud de cita online</div>
          <h1 className="booking-h1" style={{ fontSize:40, lineHeight:1.12, letterSpacing:'-1px', margin:'0 0 18px' }}>Tu recuperación puede empezar hoy.</h1>
          <p style={{ color:'#b7e4c7', lineHeight:1.7, margin:0 }}>Elige el horario que mejor te venga. Nuestro equipo revisará la solicitud y te confirmará la cita.</p>
          <div style={{ display:'grid', gap:12, marginTop:32 }}>
            {['Sin registro ni contraseña','Confirmación por teléfono, y por correo si lo indicas','Atención personalizada de 50 minutos'].map(item => (
              <div key={item} style={{ display:'flex', alignItems:'center', gap:10, color:'#d8f3dc', fontSize:14 }}>
                <span style={{ width:24, height:24, borderRadius:'50%', background:'rgba(82,183,136,0.18)', color:'#74c69d', display:'flex', alignItems:'center', justifyContent:'center' }}><Ic.Check /></span>
                {item}
              </div>
            ))}
          </div>
        </div>
        <button onClick={onBack} style={{ position:'relative', width:'fit-content', display:'flex', alignItems:'center', gap:8, border:'none', background:'none', color:'#b7e4c7', padding:0, cursor:'pointer', fontFamily:'Inter', fontWeight:600 }}>
          <span style={{ transform:'rotate(180deg)', display:'flex' }}><Ic.Arrow /></span> Volver a FootFisio
        </button>
      </div>
      <div className="booking-form-side" style={{ padding:'48px clamp(32px, 7vw, 96px)', display:'flex', alignItems:'center' }}>
        <div style={{ width:'100%', maxWidth:620, margin:'0 auto' }}>
          {!sent ? (
            <>
              <div style={{ marginBottom:28 }}>
                <h2 style={{ fontSize:28, color:'#162d20', margin:'0 0 6px' }}>Solicita tu cita</h2>
                <p style={{ color:'#4f6b5b', fontSize:14, margin:0 }}>Cuéntanos quién eres y elige entre las horas disponibles.</p>
              </div>
              <form className="booking-form" onSubmit={submit} noValidate style={{ background:'white', border:'1px solid #e2ebe5', borderRadius:18, padding:28, boxShadow:'0 18px 50px rgba(22,45,32,0.08)', display:'flex', flexDirection:'column', gap:18 }}>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position:'absolute', left:'-10000px', width:1, height:1 }} />
                <FormField label="Nombre y apellidos" htmlFor="bk-patient" error={show('patient')} errorId="bk-patient-err">
                  <input id="bk-patient" name="name" autoComplete="name" type="text" value={form.patient} onChange={e => set('patient', e.target.value)} onBlur={() => touch('patient')} placeholder="Ej. Laura Sánchez" aria-invalid={!!show('patient')} aria-describedby={show('patient') ? 'bk-patient-err' : undefined} style={invalid('patient')} />
                </FormField>
                <FormRow>
                  <FormField label="Celular" htmlFor="bk-phone" error={show('phone')} errorId="bk-phone-err">
                    <PhoneInput id="bk-phone" value={form.phone} onChange={v => set('phone', v)} onBlur={() => touch('phone')} invalid={!!show('phone')} quiet />
                  </FormField>
                  <FormField label="Correo electrónico (opcional)" htmlFor="bk-email" error={show('email')} errorId="bk-email-err">
                    <input id="bk-email" name="email" autoComplete="email" type="email" value={form.email} onChange={e => set('email', e.target.value)} onBlur={() => touch('email')} placeholder="tu@correo.com" aria-invalid={!!show('email')} style={invalid('email')} />
                    {!show('email') && <span style={{ display:'block', marginTop:6, color:'#4f6b5b', fontSize:12 }}>Si lo escribes, te enviaremos un correo con los datos de tu solicitud.</span>}
                  </FormField>
                </FormRow>
                {askDni && (
                  <FormField label="DNI (opcional)" htmlFor="bk-dni" error={show('dni')} errorId="bk-dni-err">
                    <input id="bk-dni" name="dni" type="text" inputMode="numeric" autoComplete="off" maxLength={8} value={form.dni} onChange={e => set('dni', e.target.value.replace(/\D/g, '').slice(0, 8))} onBlur={() => touch('dni')} placeholder="8 dígitos" aria-invalid={!!show('dni')} style={invalid('dni')} />
                    <span style={{ display:'block', marginTop:6, color:'#4f6b5b', fontSize:12 }}>Nos ayuda a encontrar tu ficha si ya te atendiste con nosotros. Si prefieres, puedes darlo en recepción.</span>
                  </FormField>
                )}
                <FormField label="Motivo de la consulta" htmlFor="bk-treatment">
                  <select id="bk-treatment" value={form.treatment} onChange={e => set('treatment', e.target.value)}>
                    {['Valoración inicial','Fisioterapia general','Fisioterapia deportiva','Rehabilitación','Terapia manual'].map(item => <option key={item}>{item}</option>)}
                  </select>
                </FormField>
                <FormField label="Especialista" htmlFor="bk-doctor">
                  <select id="bk-doctor" value={form.doctor} onChange={e => set('doctor', e.target.value)} disabled={specialistsLoading || noSpecialists}>
                    <option value="">{specialistsLoading ? 'Cargando especialistas…' : 'Sin preferencia (el primero disponible)'}</option>
                    {specialists.map(doctor => <option key={doctor} value={doctor}>{doctor}</option>)}
                  </select>
                  {noSpecialists && <span style={{ display:'block', marginTop:6, color:'#b91c1c', fontSize:12 }}>La clínica todavía no tiene especialistas activos configurados.</span>}
                </FormField>
                <FormField label="Fecha preferida" htmlFor="bk-date" error={show('date')} errorId="bk-date-err">
                  <input id="bk-date" type="date" min={today} value={form.date} onChange={e => { set('date', e.target.value); touch('date') }} aria-invalid={!!show('date')} style={invalid('date')} />
                </FormField>
                <div>
                  <span id="bk-time-label" style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Hora preferida</span>
                  <div id="bk-time" tabIndex={-1} role="radiogroup" aria-labelledby="bk-time-label" aria-busy={slotsLoading} style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8 }}>
                    {(slots.length ? slots : []).map(slot => {
                      const selected = form.time === slot.time
                      return <button key={slot.time} type="button" role="radio" aria-checked={selected} disabled={!slot.available || slotsLoading}
                        onClick={() => { set('time', slot.time); touch('time') }}
                        title={slot.available ? undefined : 'Horario no disponible'}
                        style={{ padding:'11px 0', borderRadius:10, fontSize:14, fontWeight:600, cursor:slot.available ? 'pointer' : 'not-allowed', fontFamily:'Inter',
                          border:`1.5px solid ${selected ? '#2d6a4f' : '#d5e3da'}`, background:selected ? '#2d6a4f' : slot.available ? 'white' : '#f1f5f2',
                          color:selected ? 'white' : slot.available ? '#162d20' : '#8a9d92', textDecoration:slot.available ? 'none' : 'line-through', opacity:slotsLoading ? 0.6 : 1 }}>{slot.time}</button>
                    })}
                  </div>
                  <p aria-live="polite" style={{ margin:'8px 0 0', fontSize:12, color: slotsError ? '#b91c1c' : '#4f6b5b' }}>
                    {slotsLoading ? 'Consultando horas disponibles…'
                      : slotsError ? slotsError
                      : !form.date || form.date < today || isSunday(form.date) ? 'Elige un día válido para ver las horas disponibles.'
                      : slots.length > 0 && !slots.some(slot => slot.available) ? 'No quedan horas libres ese día. Prueba con otra fecha u otro especialista.'
                      : 'Las horas tachadas ya están ocupadas.'}
                  </p>
                  {show('time') && !slotsLoading && <span role="alert" style={{ display:'block', marginTop:4, color:'#b91c1c', fontSize:12 }}>{errors.time}</span>}
                </div>
                <div>
                  <label style={{ display:'flex', alignItems:'flex-start', gap:10, fontSize:12, lineHeight:1.55, color:'#3f564a' }}>
                    <input id="bk-privacy" type="checkbox" checked={privacyAccepted} onChange={e => { setPrivacyAccepted(e.target.checked); touch('privacy') }} aria-invalid={!!show('privacy')} style={{ marginTop:3 }} />
                    <span>Autorizo a FootFisio a utilizar mis datos de contacto exclusivamente para gestionar esta solicitud de cita y comunicarse conmigo sobre ella. No es una confirmación automática de la cita.</span>
                  </label>
                  {show('privacy') && <span role="alert" style={{ display:'block', marginTop:6, color:'#b91c1c', fontSize:12 }}>{errors.privacy}</span>}
                </div>
                {error && (
                  <div role="alert" style={{ color:'#b91c1c', background:'#fee2e2', padding:12, borderRadius:8, fontSize:13, lineHeight:1.5 }}>
                    <p style={{ margin:0 }}>{error}</p>
                    <p style={{ margin:'6px 0 0', color:'#7f1d1d' }}>¿Prefieres que te atendamos ahora? Llama al <a href={CLINIC_TEL} style={{ color:'inherit', fontWeight:700 }}>{CLINIC_PHONE}</a> o escribe por <a href={CLINIC_WHATSAPP} target="_blank" rel="noreferrer" style={{ color:'inherit', fontWeight:700 }}>WhatsApp</a>.</p>
                  </div>
                )}
                <button type="submit" disabled={submitting || specialistsLoading || noSpecialists} className="btn-primary" style={{ padding:'13px', fontSize:15, display:'flex', alignItems:'center', justifyContent:'center', gap:8, opacity:submitting?0.65:1 }}>
                  {submitting ? 'Enviando solicitud…' : <>Solicitar cita <Ic.Arrow /></>}
                </button>
                <p style={{ color:'#4f6b5b', fontSize:12, lineHeight:1.6, margin:0, textAlign:'center' }}>La solicitud quedará pendiente hasta que recepción la confirme.</p>
              </form>
            </>
          ) : (
            <div role="status" style={{ background:'white', border:'1px solid #e2ebe5', borderRadius:18, padding:'36px 32px', textAlign:'center', boxShadow:'0 18px 50px rgba(22,45,32,0.08)' }}>
              <div style={{ width:64, height:64, borderRadius:'50%', background:'#d1fae5', color:'#047857', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}><Ic.Check /></div>
              <h2 style={{ fontSize:26, color:'#162d20', margin:'0 0 10px' }}>Solicitud recibida</h2>
              <p style={{ color:'#4f6b5b', lineHeight:1.7, margin:'0 0 20px' }}>Gracias, {form.patient.trim().split(/\s+/)[0]}. Tu cita aún <strong>no está confirmada</strong>: recepción te llamará al {formatoCelular(form.phone)} para confirmarla.{result?.emailSent && form.email ? ` También te enviamos un correo a ${form.email.trim()}.` : ''}</p>
              <dl style={{ textAlign:'left', background:'#f0f7f2', borderRadius:12, padding:'16px 20px', margin:'0 0 22px', display:'grid', gridTemplateColumns:'auto 1fr', gap:'8px 18px', fontSize:14, color:'#162d20' }}>
                <dt style={{ color:'#4f6b5b' }}>Fecha</dt><dd style={{ margin:0, fontWeight:600 }}>{(text => text.charAt(0).toUpperCase() + text.slice(1))(new Date(`${form.date}T12:00:00-05:00`).toLocaleDateString('es-PE', { weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'America/Lima' }))}</dd>
                <dt style={{ color:'#4f6b5b' }}>Hora</dt><dd style={{ margin:0, fontWeight:600 }}>{form.time} (50 min)</dd>
                <dt style={{ color:'#4f6b5b' }}>Motivo</dt><dd style={{ margin:0, fontWeight:600 }}>{form.treatment}</dd>
                <dt style={{ color:'#4f6b5b' }}>Especialista</dt><dd style={{ margin:0, fontWeight:600 }}>{assigned || 'Se asignará al confirmar'}</dd>
                {result?.appointmentId !== undefined && <><dt style={{ color:'#4f6b5b' }}>N.º de solicitud</dt><dd style={{ margin:0, fontWeight:600 }}>#{result.appointmentId}</dd></>}
              </dl>
              <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap' }}>
                <button className="btn-secondary" onClick={() => downloadCalendar(form.date, form.time, assigned, form.treatment)}>Añadir al calendario</button>
                <button className="btn-primary" onClick={onBack}>Volver al inicio</button>
              </div>
              <p style={{ color:'#4f6b5b', fontSize:12, margin:'18px 0 0' }}>¿Necesitas cambiar algo? Llámanos al <a href={CLINIC_TEL} style={{ color:'#2d6a4f', fontWeight:600 }}>{CLINIC_PHONE}</a>.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Inicio ────────────────────────────────────────────────────────────────

function InicioPag({ appointments, onNav, role, pendingRequests = 0, urgentRequests = 0, unclosedCount = 0 }: { appointments: Appointment[]; onNav: (p: Page) => void; role: Role; pendingRequests?: number; urgentRequests?: number; unclosedCount?: number }) {
  const today = new Date().toLocaleDateString('es-PE', { day:'numeric', month:'long', year:'numeric' })
  const pending = appointments.filter(a => a.status === 'En espera').length
  const confirmed = appointments.filter(a => a.status === 'Confirmada' || a.status === 'En espera').length
  return (
    <div>
      <div className="dash-hero" style={{ borderRadius:16, background:'linear-gradient(135deg, #1a3d2b 0%, #162d20 100%)', padding:'36px 40px', display:'flex', alignItems:'center', gap:32, marginBottom:32, position:'relative', overflow:'hidden' }}>
        <div style={{ flex:1, position:'relative' }}>
          <div style={{ fontSize:11, color:'#52b788', letterSpacing:'0.14em', textTransform:'uppercase', fontWeight:600, marginBottom:12 }}>• {role === 'therapist' ? 'Tu jornada de hoy' : 'Tu clínica, en movimiento'}</div>
          <h2 className="dash-hero-h2" style={{ fontFamily:'Instrument Sans', fontSize:32, fontWeight:700, color:'white', margin:'0 0 12px', letterSpacing:'-0.8px', lineHeight:1.2 }}>{role === 'therapist' ? <>Todo preparado para<br />tus pacientes de hoy.</> : <>Cada paso cuenta<br />en su recuperación.</>}</h2>
          <p style={{ fontSize:14, color:'#b7e4c7', margin:'0 0 20px', lineHeight:1.6, maxWidth:380 }}>{role === 'therapist' ? 'Consulta tus próximas sesiones, tratamientos y estados sin perder detalle.' : 'Organiza tus citas, acompaña a tus pacientes y dedica más tiempo a lo que realmente importa.'}</p>
          <button onClick={() => onNav('agenda')} style={{ display:'inline-flex', alignItems:'center', gap:8, color:'white', background:'none', border:'none', cursor:'pointer', fontFamily:'Inter', fontSize:14, fontWeight:600, padding:0 }}>
            Ver agenda de hoy <Ic.Arrow />
          </button>
        </div>
        <div className="dash-hero-img" style={{ width:160, height:140, borderRadius:14, overflow:'hidden', flexShrink:0, background:'rgba(82,183,136,0.1)' }}>
          <img src="https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=320&h=280&fit=crop&auto=format" alt="Fisioterapeuta" style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
        </div>
      </div>
      {pendingRequests > 0 && role !== 'therapist' && (
        <button onClick={() => onNav('agenda')} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, width:'100%', marginBottom:24, padding:'14px 18px', border:'1.5px solid #fde68a', background:'#fffbeb', borderRadius:12, cursor:'pointer', fontFamily:'Inter', fontSize:14, color:'#92400e', textAlign:'left' }}>
          <span><strong>{pendingRequests}</strong> {pendingRequests === 1 ? 'solicitud de cita espera' : 'solicitudes de cita esperan'} confirmación</span>
          <span style={{ display:'flex', alignItems:'center', gap:6, fontWeight:600 }}>Revisar <Ic.Arrow /></span>
        </button>
      )}
      {unclosedCount > 0 && (
        <button onClick={() => onNav('agenda')} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, width:'100%', marginBottom:24, padding:'14px 18px', border:'1.5px solid #fed7aa', background:'#fff7ed', borderRadius:12, cursor:'pointer', fontFamily:'Inter', fontSize:14, color:'#9a3412', textAlign:'left' }}>
          <span><strong>{unclosedCount}</strong> {unclosedCount === 1 ? 'cita ya terminó y falta cerrarla' : 'citas ya terminaron y falta cerrarlas'} (Atendida / No asistió)</span>
          <span style={{ display:'flex', alignItems:'center', gap:6, fontWeight:600, whiteSpace:'nowrap' }}>Cerrar <Ic.Arrow /></span>
        </button>
      )}
      {urgentRequests > 0 && role !== 'therapist' && (
        <button onClick={() => onNav('agenda')} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, width:'100%', marginBottom:24, padding:'14px 18px', border:'1.5px solid #fecaca', background:'#fef2f2', borderRadius:12, cursor:'pointer', fontFamily:'Inter', fontSize:14, color:'#991b1b', textAlign:'left' }}>
          <span><strong>{urgentRequests}</strong> {urgentRequests === 1 ? 'solicitud sigue en espera' : 'solicitudes siguen en espera'} y su fecha es hoy o ya pasó: confirma o cancela para no dejar al paciente sin respuesta</span>
          <span style={{ display:'flex', alignItems:'center', gap:6, fontWeight:600, whiteSpace:'nowrap' }}>Atender <Ic.Arrow /></span>
        </button>
      )}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
        <div>
          <h3 style={{ fontFamily:'Instrument Sans', fontSize:20, fontWeight:700, color:'#162d20', margin:0 }}>Resumen de hoy</h3>
          <p style={{ fontSize:13, color:'#6b8c78', margin:'4px 0 0' }}>Tu actividad de un vistazo</p>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'#6b8c78' }}>
          <Ic.Calendar />{today.charAt(0).toUpperCase()+today.slice(1)}
        </div>
      </div>
      <div className="stat-grid" style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:16, marginBottom:28 }}>
        <StatCard icon={<Ic.Calendar />} label="Citas programadas" value={String(appointments.length).padStart(2,'0')} sub="Para el día de hoy" iconBg="#e8f5ee" />
        <StatCard icon={<Ic.Users />} label="Citas confirmadas" value={String(confirmed).padStart(2,'0')} sub="Confirmadas hoy" iconBg="#e0f2fe" />
        <StatCard icon={<Ic.Activity />} label="Citas pendientes" value={String(pending).padStart(2,'0')} sub="Por atender hoy" iconBg="#fef3c7" />
        <StatCard icon={<Ic.Card />} label="Atendidas" value={String(appointments.filter(a=>a.status==='Atendida').length).padStart(2,'0')} sub="Completadas hoy" iconBg="#ede9fe" />
      </div>
      <div className="dash-split" style={{ display:'grid', gridTemplateColumns:'1fr 280px', gap:20 }}>
        <Card>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
            <div>
              <h4 style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:17, color:'#162d20', margin:0 }}>Próximas citas</h4>
              <p style={{ fontSize:12, color:'#6b8c78', margin:'4px 0 0' }}>Organiza tu jornada sin perder detalle</p>
            </div>
            <button onClick={() => onNav('agenda')} style={{ display:'flex', alignItems:'center', gap:6, color:'#2d6a4f', background:'none', border:'none', cursor:'pointer', fontFamily:'Inter', fontSize:13, fontWeight:600 }}>
              Ver agenda completa <Ic.Arrow />
            </button>
          </div>
          {appointments.slice(0,4).map((a, i) => (
            <div key={a.id} style={{ display:'flex', alignItems:'center', gap:16, padding:'14px 0', borderBottom: i<3 ? '1px solid #f0f4f1' : 'none' }}>
              <div style={{ textAlign:'right', minWidth:44 }}>
                <div style={{ fontFamily:'Instrument Sans', fontSize:14, fontWeight:700, color:'#162d20' }}>{a.time}</div>
                <div style={{ fontSize:11, color:'#9ca3af' }}>{a.duration}</div>
              </div>
              <div style={{ width:3, height:40, background:'#52b788', borderRadius:2, flexShrink:0 }}/>
              <Avatar initials={a.initials} color={a.color} size={34} />
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontWeight:600, fontSize:14, color:'#162d20' }}>{a.patient}</div>
                <div style={{ fontSize:12, color:'#6b8c78', marginTop:1 }}>{a.treatment} · {a.doctor}</div>
              </div>
              <StatusBadge status={a.status} />
            </div>
          ))}
        </Card>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:17, color:'#162d20', margin:'0 0 4px' }}>Accesos rápidos</h4>
          <p style={{ fontSize:12, color:'#6b8c78', margin:'0 0 20px' }}>Lo que necesitas, a un clic</p>
          {(role === 'therapist' ? [
            { icon:<Ic.Calendar />, label:'Ver mi agenda', sub:'Consulta tu jornada', page:'agenda' as Page },
            { icon:<Ic.Clipboard />, label:'Historial clínico', sub:'Registra la evolución', page:'historial' as Page },
            { icon:<Ic.List />, label:'Ver secuencias', sub:'Consulta protocolos', page:'secuencias' as Page },
          ] : [
            { icon:<Ic.Users />, label:'Registrar paciente', sub:'Añade una nueva ficha', page:'pacientes' as Page },
            { icon:<Ic.Calendar />, label:'Programar cita', sub:'Reserva un horario', page:'agenda' as Page },
            { icon:<Ic.Card />, label:'Gestionar pagos', sub:'Consulta saldos pendientes', page:'pagos' as Page },
          ]).map((item, i) => (
            <button key={i} onClick={() => onNav(item.page)} style={{ width:'100%', display:'flex', alignItems:'center', gap:14, padding:'14px 0', background:'none', border:'none', borderBottom:i<2?'1px solid #f0f4f1':'none', cursor:'pointer', textAlign:'left' }}>
              <div style={{ width:40, height:40, borderRadius:10, background:'#e8f5ee', display:'flex', alignItems:'center', justifyContent:'center', color:'#2d6a4f', flexShrink:0 }}>{item.icon}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600, fontSize:14, color:'#162d20' }}>{item.label}</div>
                <div style={{ fontSize:12, color:'#6b8c78', marginTop:1 }}>{item.sub}</div>
              </div>
              <span style={{ color:'#9ca3af' }}><Ic.Chevron /></span>
            </button>
          ))}
        </Card>
      </div>
    </div>
  )
}

// ─── Agenda ────────────────────────────────────────────────────────────────

function AgendaPag({ data, setData, patients, doctorNames = [], readOnly = false, role, onOpenHistorial }: { data: Appointment[]; setData: React.Dispatch<React.SetStateAction<Appointment[]>>; patients: Patient[]; doctorNames?: string[]; readOnly?: boolean; role: Role; onOpenHistorial?: (patient: string) => void }) {
  const [filter, setFilter] = useState('Todas')
  // El terapeuta abre la agenda en "Hoy"; recepción y administración ven todas las citas.
  const [periodo, setPeriodo] = useState<'Hoy' | 'Próximas' | 'Pasadas' | 'Todas'>(readOnly ? 'Hoy' : 'Todas')
  const [modal, setModal] = useState<null | 'add' | Appointment>(null)
  const [deleting, setDeleting] = useState<Appointment | null>(null)
  const patientNames = patients.map(p => p.name)
  const hoy = limaToday()
  const enPeriodo = (a: Appointment) => {
    const f = a.date || hoy
    return periodo === 'Todas' ? true : periodo === 'Hoy' ? f === hoy : periodo === 'Próximas' ? f > hoy : f < hoy
  }
  const filtered = data
    .filter(a => filter === 'Todas' || estadoVisible(a) === filter)
    .filter(enPeriodo)
    .sort((a, b) => `${a.date || hoy}${a.time}`.localeCompare(`${b.date || hoy}${b.time}`) * (periodo === 'Pasadas' ? -1 : 1))
  const sinCerrar = data.filter(a => porCerrar(a)).length
  const marcarNoAsistio = (a: Appointment) => {
    if (!window.confirm(`¿Registrar que ${a.patient} no asistió a su cita de las ${a.time}?`)) return
    setData(d => d.map(x => x.id === a.id ? { ...x, status: 'No asistió' } : x))
  }
  const marcarAtendida = async (a: Appointment) => {
    const mensaje = role === 'receptionist'
      ? `¿Confirmas que ${a.patient} recibió su sesión? Esta acción quedará registrada como una corrección realizada por recepción.`
      : `¿Confirmas que terminaste la sesión de ${a.patient}?`
    if (!window.confirm(mensaje)) return
    try {
      await marcarCitaAtendidaPersistida(a.id)
      setData(d => d.map(x => x.id === a.id ? { ...x, status: 'Atendida' } : x))
    } catch (error) {
      window.alert(`No se pudo registrar la atención: ${error instanceof Error ? error.message : 'Error de conexión'}`)
    }
  }
  const exportarAgenda = () => descargarCSV(`agenda-${hoy}.csv`, [
    ['Fecha', 'Hora', 'Paciente', 'Teléfono', 'Tratamiento', 'Especialista', 'Duración', 'Estado'],
    ...filtered.map(a => [a.date || hoy, a.time, a.patient, a.phone || '', a.treatment, a.doctor, a.duration, a.status]),
  ])
  const save = (a: Appointment) => setData(d => a.id && d.find(x => x.id===a.id) ? d.map(x => x.id===a.id ? a : x) : [...d, a])
  const pendientes = readOnly ? [] : data.filter(a => a.status === 'En espera').sort((a, b) => `${a.date ?? ''}${a.time}`.localeCompare(`${b.date ?? ''}${b.time}`))
  const decidir = async (a: Appointment, status: 'Confirmada' | 'Cancelada') => {
    if (status === 'Cancelada' && !window.confirm(`¿Cancelar la solicitud de ${a.patient}?${patientOf(a)?.email ? ' Se le avisará por correo.' : ''}`)) return
    try {
      await actualizarEstadoCitaPersistido(a, status)
      setData(d => d.map(x => x.id === a.id ? { ...x, status } : x))
    } catch (error) {
      window.alert(`No se pudo actualizar la cita: ${error instanceof Error ? error.message : 'Error de conexión'}`)
    }
  }
  const patientOf = (a: Appointment) => patients.find(p => p.name === a.patient)
  return (
    <div>
      <PageHeader title="Agenda" sub="Gestiona todas tus citas del día"
        action={readOnly ? undefined : <button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Nueva cita</button>} />
      {sinCerrar > 0 && (
        <button onClick={() => { setPeriodo('Todas'); setFilter('Por cerrar') }} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, width:'100%', marginBottom:20, padding:'14px 18px', border:'1.5px solid #fed7aa', background:'#fff7ed', borderRadius:12, cursor:'pointer', fontFamily:'Inter', fontSize:14, color:'#9a3412', textAlign:'left' }}>
          <span><strong>{sinCerrar}</strong> {sinCerrar === 1 ? 'cita ya terminó' : 'citas ya terminaron'} y falta cerrarla: marca <strong>Atendida</strong> o <strong>No asistió</strong></span>
          <span style={{ fontWeight:600, whiteSpace:'nowrap' }}>Ver →</span>
        </button>
      )}
      {pendientes.length > 0 && (
        <div style={{ marginBottom:20 }}>
          <Card>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
              <h4 style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:17, color:'#162d20', margin:0 }}>Solicitudes por confirmar</h4>
              <span style={{ background:'#fef3c7', color:'#92400e', fontSize:12, fontWeight:700, padding:'3px 10px', borderRadius:20 }}>{pendientes.length}</span>
            </div>
            <p style={{ fontSize:12, color:'#6b8c78', margin:'0 0 16px' }}>Llama o escribe al paciente y confirma. Si dejó correo, se le avisa automáticamente al confirmar o cancelar.</p>
            <div style={{ display:'grid', gap:10 }}>
              {pendientes.map(a => {
                const patient = patientOf(a)
                const digits = (a.phone || patient?.phone || '').replace(/\D/g, '').replace(/^51(?=\d{9}$)/, '')
                const mail = a.email || patient?.email
                return (
                  <div key={a.id} style={{ display:'flex', alignItems:'center', gap:14, flexWrap:'wrap', padding:'12px 14px', border:'1.5px solid #fde68a', background:'#fffbeb', borderRadius:12 }}>
                    <Avatar initials={a.initials} color={a.color} size={36} />
                    <div style={{ flex:'1 1 200px', minWidth:0 }}>
                      <div style={{ fontWeight:600 }}>{a.patient}</div>
                      <div style={{ fontSize:12, color:'#6b8c78' }}>
                        {a.date ? new Date(`${a.date}T12:00:00`).toLocaleDateString('es-PE', { weekday:'short', day:'2-digit', month:'2-digit' }) : 'Hoy'} · {a.time} · {a.doctor}{a.treatment ? ` · ${a.treatment}` : ''}
                      </div>
                      <div style={{ fontSize:12, marginTop:4, display:'flex', gap:12, flexWrap:'wrap' }}>
                        {digits.length === 9
                          ? <><a href={`tel:+51${digits}`} style={{ color:'#2d6a4f', fontWeight:600 }}>Llamar {formatoCelular(digits)}</a><a href={`https://wa.me/51${digits}`} target="_blank" rel="noopener noreferrer" style={{ color:'#2d6a4f', fontWeight:600 }}>WhatsApp</a></>
                          : <span style={{ color:'#9ca3af' }}>Sin teléfono válido</span>}
                        <span style={{ color: mail ? '#6b8c78' : '#9ca3af' }}>{mail ? `Se avisará a ${mail}` : 'Sin correo: avisar por teléfono'}</span>
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:8 }}>
                      <button className="btn-primary" onClick={() => decidir(a, 'Confirmada')}>Confirmar</button>
                      <button className="btn-secondary" onClick={() => decidir(a, 'Cancelada')}>Cancelar</button>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      )}
      <Card>
        <div style={{ display:'flex', gap:8, marginBottom:12, flexWrap:'wrap', alignItems:'center' }}>
          {(['Hoy','Próximas','Pasadas','Todas'] as const).map(pr => (
            <button key={pr} onClick={() => setPeriodo(pr)} style={{ padding:'7px 16px', borderRadius:8, border:periodo===pr?'1.5px solid #2d6a4f':'1.5px solid #e2ebe5', background:periodo===pr?'#e8f5ee':'white', color:periodo===pr?'#2d6a4f':'#6b8c78', fontFamily:'Inter', fontSize:13, fontWeight:periodo===pr?700:500, cursor:'pointer' }}>{pr}</button>
          ))}
          {!readOnly && <button className="btn-secondary" style={{ marginLeft:'auto', padding:'7px 14px', fontSize:13 }} onClick={exportarAgenda} disabled={filtered.length === 0}>Exportar a Excel (CSV)</button>}
        </div>
        <div style={{ display:'flex', gap:8, marginBottom:20, flexWrap:'wrap' }}>
          {['Todas','Por cerrar','Confirmada','En espera','Reprogramada','Atendida','No asistió','Cancelada'].map(s => (
            <button key={s} onClick={() => setFilter(s)} style={{ padding:'7px 16px', borderRadius:20, border:filter===s?'none':'1.5px solid #e2ebe5', background:filter===s?'#2d6a4f':'white', color:filter===s?'white':'#6b8c78', fontFamily:'Inter', fontSize:13, fontWeight:filter===s?600:400, cursor:'pointer', transition:'all 0.15s' }}>{s}</button>
          ))}
        </div>
        <div className="table-wrap"><table>
          <thead><tr><th>Fecha</th><th>Hora</th><th>Paciente</th><th>Tratamiento</th><th>Especialista</th><th>Duración</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {filtered.map(a => (
              <tr key={a.id}>
                <td style={{ color:'#6b8c78', whiteSpace:'nowrap' }}>{a.date ? new Date(`${a.date}T12:00:00`).toLocaleDateString('es-PE', { day:'2-digit', month:'2-digit' }) : 'Hoy'}</td>
                <td><span style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:15 }}>{a.time}</span></td>
                <td><div style={{ display:'flex', alignItems:'center', gap:10 }}><Avatar initials={a.initials} color={a.color} size={32} /><div><div style={{ fontWeight:500 }}>{a.patient}</div>{(a.phone || a.email) && <div style={{ fontSize:11, color:'#9ca3af', marginTop:2 }}>{a.phone || a.email}</div>}</div></div></td>
                <td style={{ color:'#6b8c78' }}>{a.treatment}</td>
                <td style={{ color:'#6b8c78' }}>{a.doctor}</td>
                <td style={{ color:'#6b8c78' }}>{a.duration}</td>
                <td><StatusBadge status={estadoVisible(a)} />{a.status === 'Atendida' && a.attendedBy && <div title={a.attendedBy} style={{ fontSize:10, color:'#718477', marginTop:4, maxWidth:180 }}>Por: {a.attendedBy.split(' · ')[0]}</div>}</td>
                <td><div style={{ display:'flex', alignItems:'center', gap:8, justifyContent:'flex-end', flexWrap:'wrap' }}>
                  {!readOnly && porCerrar(a) && <button className="btn-secondary" style={{ padding:'5px 10px', fontSize:12, whiteSpace:'nowrap' }} onClick={() => marcarNoAsistio(a)}>No asistió</button>}
                  {['Confirmada','En espera'].includes(a.status) && <button className="btn-secondary" style={{ padding:'5px 10px', fontSize:12, whiteSpace:'nowrap' }} onClick={() => void marcarAtendida(a)}>✓ Registrar atendida</button>}
                  {onOpenHistorial && <button className="btn-secondary" style={{ padding:'5px 10px', fontSize:12, whiteSpace:'nowrap' }} onClick={() => onOpenHistorial(a.patient)}>Historial</button>}
                  {!readOnly && <RowActions onEdit={() => setModal(a)} onDelete={() => setDeleting(a)} />}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {filtered.length===0 && <div style={{ textAlign:'center', color:'#9ca3af', padding:'40px 0', fontSize:14 }}>No hay citas con ese filtro</div>}
      </Card>
      {modal && (
        <Modal title={modal==='add' ? 'Nueva cita' : 'Editar cita'} onClose={() => setModal(null)}>
          <AppointmentForm initial={modal==='add' ? undefined : modal} patientNames={patientNames} doctorNames={doctorNames} onSave={save} onClose={() => setModal(null)} lockPeople={readOnly} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={`cita de ${deleting.patient} a las ${deleting.time}`} onConfirm={() => {
        const cita = deleting
        void eliminarCitaPersistida(cita.id).then(() => {
          setData(d => d.filter(x => x.id !== cita.id))
        }).catch(error => {
          window.alert(`No se pudo eliminar la cita: ${error instanceof Error ? error.message : 'Error de conexión'}`)
        })
      }} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Pacientes ─────────────────────────────────────────────────────────────

function PacientesPag({ data, setData, doctorNames = [], readOnly = false }: { data: Patient[]; setData: React.Dispatch<React.SetStateAction<Patient[]>>; doctorNames?: string[]; readOnly?: boolean }) {
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<null | 'add' | Patient>(null)
  const [deleting, setDeleting] = useState<Patient | null>(null)
  const filtered = data.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.condition.toLowerCase().includes(search.toLowerCase()))
  const save = (p: Patient) => setData(d => p.id && d.find(x => x.id===p.id) ? d.map(x => x.id===p.id ? p : x) : [...d, p])
  return (
    <div>
      <PageHeader title="Pacientes" sub="Gestiona la ficha de cada paciente"
        action={readOnly ? undefined : <button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Nuevo paciente</button>} />
      <Card>
        <div style={{ position:'relative', maxWidth:340, marginBottom:20 }}>
          <div style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'#9ca3af' }}><Ic.Search /></div>
          <input type="text" placeholder="Buscar paciente o condición..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft:38, fontSize:14 }} />
        </div>
        <div className="table-wrap"><table>
          <thead><tr><th>Paciente</th><th>Edad</th><th>Condición</th><th>Especialista</th><th>Última visita</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {filtered.map(p => (
              <tr key={p.id}>
                <td><div style={{ display:'flex', alignItems:'center', gap:12 }}><Avatar initials={p.initials} color={p.color} size={36} /><div><div style={{ fontWeight:600 }}>{p.name}</div><div style={{ fontSize:12, color:'#6b8c78' }}>{p.email}</div></div></div></td>
                <td>{p.age} años</td>
                <td style={{ color:'#6b8c78' }}>{p.condition}</td>
                <td style={{ color:'#6b8c78' }}>{p.doctor}</td>
                <td style={{ color:'#6b8c78' }}>{p.lastVisit}</td>
                <td><StatusBadge status={p.status} /></td>
                <td><RowActions onEdit={() => setModal(p)} onDelete={readOnly ? undefined : () => setDeleting(p)} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {filtered.length===0 && <div style={{ textAlign:'center', color:'#9ca3af', padding:'40px 0', fontSize:14 }}>No se encontraron pacientes</div>}
      </Card>
      {modal && (
        <Modal title={modal==='add' ? 'Nuevo paciente' : 'Editar paciente'} onClose={() => setModal(null)}>
          <PatientForm initial={modal==='add' ? undefined : modal} doctorNames={doctorNames} onSave={save} onClose={() => setModal(null)} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={deleting.name} onConfirm={() => setData(d => d.filter(x => x.id!==deleting!.id))} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Historial ─────────────────────────────────────────────────────────────

function HistorialPag({ data, setData, patients }: { data: HistoryEntry[]; setData: React.Dispatch<React.SetStateAction<HistoryEntry[]>>; patients: Patient[] }) {
  const [modal, setModal] = useState<null | 'add' | HistoryEntry>(null)
  const [deleting, setDeleting] = useState<HistoryEntry | null>(null)
  const patientNames = patients.map(p => p.name)
  const save = (h: HistoryEntry) => setData(d => h.id && d.find(x => x.id===h.id) ? d.map(x => x.id===h.id ? h : x) : [...d, h])
  return (
    <div>
      <PageHeader title="Historial Clínico" sub="Registro completo de sesiones y diagnósticos"
        action={<button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Nueva entrada</button>} />
      <Card style={{ marginBottom:20 }}>
        <div className="table-wrap"><table>
          <thead><tr><th>Paciente</th><th>Fecha</th><th>Diagnóstico</th><th>Tratamiento</th><th>Especialista</th><th>Sesión</th><th></th></tr></thead>
          <tbody>
            {data.map(h => (
              <tr key={h.id}>
                <td style={{ fontWeight:600 }}>{h.patient}</td>
                <td style={{ color:'#6b8c78' }}>{h.date}</td>
                <td style={{ fontWeight:500 }}>{h.diagnosis}</td>
                <td style={{ color:'#6b8c78', maxWidth:180 }}>{h.treatment}</td>
                <td style={{ color:'#6b8c78' }}>{h.doctor}</td>
                <td style={{ textAlign:'center' }}><span style={{ background:'#e8f5ee', color:'#2d6a4f', padding:'3px 10px', borderRadius:20, fontSize:13, fontWeight:600 }}>#{h.session}</span></td>
                <td><RowActions onEdit={() => setModal(h)} onDelete={() => setDeleting(h)} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 12px' }}>Notas clínicas</h4>
      <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
        {data.map(h => (
          <Card key={h.id} style={{ padding:'16px 20px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
              <span style={{ fontWeight:600, color:'#162d20' }}>{h.patient}</span>
              <span style={{ fontSize:13, color:'#9ca3af' }}>{h.date} · Sesión #{h.session}</span>
            </div>
            <p style={{ fontSize:14, color:'#4a6358', margin:0, lineHeight:1.6 }}>{h.notes}</p>
          </Card>
        ))}
      </div>
      {modal && (
        <Modal title={modal==='add' ? 'Nueva entrada clínica' : 'Editar entrada'} onClose={() => setModal(null)}>
          <HistoryForm initial={modal==='add' ? undefined : modal} patientNames={patientNames} onSave={save} onClose={() => setModal(null)} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={`entrada de ${deleting.patient} (${deleting.date})`} onConfirm={() => setData(d => d.filter(x => x.id!==deleting!.id))} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Pagos ─────────────────────────────────────────────────────────────────

function PagosPag({ data, setData, patients }: { data: Payment[]; setData: React.Dispatch<React.SetStateAction<Payment[]>>; patients: Patient[] }) {
  const [modal, setModal] = useState<null | 'add' | Payment>(null)
  const [deleting, setDeleting] = useState<Payment | null>(null)
  const patientNames = patients.map(p => p.name)
  const save = (p: Payment) => setData(d => p.id && d.find(x => x.id===p.id) ? d.map(x => x.id===p.id ? p : x) : [...d, p])
  const total = data.reduce((s,p) => s+p.amount, 0)
  const paid = data.filter(p => p.status==='Pagado').reduce((s,p) => s+p.amount, 0)
  const pending = data.filter(p => p.status==='Pendiente').reduce((s,p) => s+p.amount, 0)
  const overdue = data.filter(p => p.status==='Vencido').reduce((s,p) => s+p.amount, 0)
  return (
    <div>
      <PageHeader title="Pagos" sub="Gestiona los pagos y saldos de la clínica"
        action={<div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <button className="btn-secondary" disabled={data.length === 0} onClick={() => descargarCSV(`pagos-${limaToday()}.csv`, [['Paciente','Concepto','Importe (S/)','Fecha','Método','Estado'], ...data.map(p => [p.patient, p.concept, p.amount, p.date, p.method, p.status])])}>Exportar a Excel (CSV)</button>
          <button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Registrar pago</button>
        </div>} />
      <div className="stat-grid" style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:16, marginBottom:24 }}>
        <StatCard icon={<Ic.Card />} label="Total facturado" value={`S/ ${total}`} sub="Este mes" iconBg="#e8f5ee" />
        <StatCard icon={<Ic.Check />} label="Cobrado" value={`S/ ${paid}`} sub="Pagos recibidos" iconBg="#d1fae5" />
        <StatCard icon={<Ic.Activity />} label="Pendiente" value={`S/ ${pending}`} sub="Por cobrar" iconBg="#fef3c7" />
        <StatCard icon={<Ic.X />} label="Vencido" value={`S/ ${overdue}`} sub="Sin cobrar" iconBg="#fee2e2" />
      </div>
      <Card>
        <div className="table-wrap"><table>
          <thead><tr><th>Paciente</th><th>Concepto</th><th>Importe</th><th>Fecha</th><th>Método</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {data.map(p => (
              <tr key={p.id}>
                <td style={{ fontWeight:600 }}>{p.patient}</td>
                <td style={{ color:'#6b8c78' }}>{p.concept}</td>
                <td style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:15 }}>S/ {p.amount}</td>
                <td style={{ color:'#6b8c78' }}>{p.date}</td>
                <td style={{ color:'#6b8c78' }}>{p.method}</td>
                <td><StatusBadge status={p.status} /></td>
                <td><RowActions onEdit={() => setModal(p)} onDelete={() => setDeleting(p)} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      {modal && (
        <Modal title={modal==='add' ? 'Registrar pago' : 'Editar pago'} onClose={() => setModal(null)}>
          <PaymentForm initial={modal==='add' ? undefined : modal} patientNames={patientNames} onSave={save} onClose={() => setModal(null)} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={`pago de ${deleting.patient} (S/ ${deleting.amount})`} onConfirm={() => setData(d => d.filter(x => x.id!==deleting!.id))} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Reportes (admin only) ─────────────────────────────────────────────────

function ReportesPag({ role, appointments, payments, patients, doctorNames = [] }: { role: Role; appointments: Appointment[]; payments: Payment[]; patients: Patient[]; doctorNames?: string[] }) {
  if (role !== 'admin') return <AccessDenied />
  const [doctorFilter, setDoctorFilter] = useState('Todos')
  // Especialistas reales: usuarios activos + los que aparezcan en las citas (sin repetir).
  const doctors = ['Todos', ...[...doctorNames, ...appointments.map(a => a.doctor)].filter(Boolean).filter((d, i, arr) => arr.findIndex(x => sameDoctor(x, d)) === i)]

  const filteredAppts = doctorFilter==='Todos' ? appointments : appointments.filter(a => sameDoctor(a.doctor, doctorFilter))
  // Últimos 4 meses (hasta el mes actual en hora de Lima), calculados con los datos reales.
  const [anioHoy, mesHoy] = limaToday().split('-').map(Number)
  const bars = [3, 2, 1, 0].map(atras => {
    const d = new Date(Date.UTC(anioHoy, mesHoy - 1 - atras, 1))
    const anio = d.getUTCFullYear(), mes = d.getUTCMonth() + 1
    const clave = `${anio}-${String(mes).padStart(2, '0')}`
    return {
      month: MESES_CORTOS[mes - 1],
      citas: filteredAppts.filter(a => (a.date || '').slice(0, 7) === clave && a.status !== 'Cancelada').length,
      // Los pagos están en dd/mm/aaaa y no tienen especialista: se cuentan solo los cobrados.
      ingresos: payments.filter(p => {
        const f = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(p.date || '')
        return p.status === 'Pagado' && !!f && Number(f[3]) === anio && Number(f[2]) === mes
      }).reduce((t, p) => t + p.amount, 0),
    }
  })
  const maxC = Math.max(1, ...bars.map(b => b.citas))
  const maxI = Math.max(1, ...bars.map(b => b.ingresos))
  const statusDist = (['Atendida','Confirmada','En espera','No asistió','Cancelada'] as AppointmentStatus[]).map(s => ({
    s, n: filteredAppts.filter(a => a.status===s).length,
    color: s==='Atendida'?'#10b981':s==='Confirmada'?'#3b82f6':s==='En espera'?'#f59e0b':s==='No asistió'?'#8b5cf6':'#ef4444'
  }))
  const total = statusDist.reduce((s,x)=>s+x.n,0)||1
  const exportarReporte = () => {
    const tratamientos = [...filteredAppts.reduce((m, a) => m.set(a.treatment, (m.get(a.treatment) || 0) + 1), new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1])
    descargarCSV(`reporte-${limaToday()}.csv`, [
      ['Reporte FootFisio', `Especialista: ${doctorFilter}`, `Generado: ${limaToday()}`],
      [],
      ['Mes', 'Citas (sin canceladas)', 'Ingresos cobrados (S/)'],
      ...bars.map(b => [b.month, b.citas, b.ingresos]),
      [],
      ['Estado', 'Cantidad'],
      ...statusDist.map(r => [r.s, r.n]),
      [],
      ['Tratamiento', 'Sesiones'],
      ...tratamientos.map(([t, n]) => [t, n]),
    ])
  }

  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:28 }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
            <h1 style={{ fontFamily:'Instrument Sans', fontSize:24, fontWeight:700, color:'#162d20', margin:0, letterSpacing:'-0.5px' }}>Reportes</h1>
            <span style={{ display:'flex', alignItems:'center', gap:4, background:'#fef3c7', color:'#92400e', fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:20, letterSpacing:'0.04em', textTransform:'uppercase' }}>
              <Ic.Shield /> Solo Admin
            </span>
          </div>
          <p style={{ fontSize:14, color:'#6b8c78', margin:0 }}>Analítica e indicadores de tu clínica</p>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:13, color:'#6b8c78', display:'flex', alignItems:'center', gap:6 }}><Ic.Filter />Filtrar por especialista:</span>
          {doctors.map(d => (
            <button key={d} onClick={() => setDoctorFilter(d)} style={{ padding:'7px 14px', borderRadius:20, border:doctorFilter===d?'none':'1.5px solid #e2ebe5', background:doctorFilter===d?'#2d6a4f':'white', color:doctorFilter===d?'white':'#6b8c78', fontFamily:'Inter', fontSize:12, fontWeight:doctorFilter===d?600:400, cursor:'pointer', transition:'all 0.15s', whiteSpace:'nowrap' }}>{d}</button>
          ))}
          <button className="btn-secondary" style={{ padding:'7px 14px', fontSize:13 }} onClick={exportarReporte}>Exportar a Excel (CSV)</button>
        </div>
      </div>

      <div className="stat-grid" style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:16, marginBottom:20 }}>
        <StatCard icon={<Ic.Calendar />} label="Total citas" value={String(filteredAppts.length)} sub="Filtradas por especialista" iconBg="#e8f5ee" />
        <StatCard icon={<Ic.Users />} label="Pacientes activos" value={String(patients.filter(p=>p.status==='Activo').length)} sub="En seguimiento" iconBg="#e0f2fe" />
        <StatCard icon={<Ic.Card />} label="Ingresos cobrados" value={`S/ ${payments.filter(p=>p.status==='Pagado').reduce((s,p)=>s+p.amount,0)}`} sub="Pagos con estado Pagado" iconBg="#ede9fe" />
        <StatCard icon={<Ic.Check />} label="Tasa de atención" value={`${Math.round((filteredAppts.filter(a=>a.status==='Atendida').length/Math.max(filteredAppts.length,1))*100)}%`} sub={`${filteredAppts.filter(a=>a.status==='No asistió').length} no asistieron`} iconBg="#d1fae5" />
      </div>

      <div className="two-col" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20, marginBottom:20 }}>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 20px' }}>Citas por mes</h4>
          <div style={{ display:'flex', alignItems:'flex-end', gap:16, height:140 }}>
            {bars.map(b => (
              <div key={b.month} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:8 }}>
                <span style={{ fontSize:12, fontWeight:700, color:'#2d6a4f' }}>{b.citas}</span>
                <div style={{ width:'100%', background:'#e8f5ee', borderRadius:6, height:`${(b.citas/maxC)*110}px`, overflow:'hidden' }}>
                  <div style={{ width:'100%', height:'100%', background:'linear-gradient(180deg, #52b788, #2d6a4f)', borderRadius:6 }}/>
                </div>
                <span style={{ fontSize:12, color:'#6b8c78' }}>{b.month}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 20px' }}>Ingresos por mes (S/)</h4>
          <div style={{ display:'flex', alignItems:'flex-end', gap:16, height:140 }}>
            {bars.map(b => (
              <div key={b.month} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:8 }}>
                <span style={{ fontSize:12, fontWeight:700, color:'#6b5bdb' }}>S/ {b.ingresos}</span>
                <div style={{ width:'100%', background:'#ede9fe', borderRadius:6, height:`${(b.ingresos/maxI)*110}px`, overflow:'hidden' }}>
                  <div style={{ width:'100%', height:'100%', background:'linear-gradient(180deg, #a78bfa, #6b5bdb)', borderRadius:6 }}/>
                </div>
                <span style={{ fontSize:12, color:'#6b8c78' }}>{b.month}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="two-col" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 16px' }}>Top tratamientos (citas filtradas)</h4>
          {[...filteredAppts.reduce((m, a) => { m.set(a.treatment, (m.get(a.treatment)||0)+1); return m }, new Map<string,number>()).entries()]
            .sort((a,b) => b[1]-a[1]).slice(0,5).map(([t, n], i) => (
            <div key={i} style={{ marginBottom:14 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:13, marginBottom:6 }}>
                <span style={{ fontWeight:500, color:'#162d20' }}>{t}</span>
                <span style={{ color:'#6b8c78' }}>{n} sesión{n!==1?'es':''}</span>
              </div>
              <div style={{ height:6, background:'#e8f5ee', borderRadius:3 }}>
                <div style={{ height:6, width:`${(n/Math.max(...filteredAppts.reduce((m,a)=>{ m.set(a.treatment,(m.get(a.treatment)||0)+1); return m },new Map<string,number>()).values()))*100}%`, background:'#52b788', borderRadius:3 }}/>
              </div>
            </div>
          ))}
          {filteredAppts.length===0 && <p style={{ color:'#9ca3af', fontSize:14 }}>Sin datos para este filtro.</p>}
        </Card>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 16px' }}>Distribución de estados</h4>
          {statusDist.map(row => (
            <div key={row.s} style={{ display:'flex', alignItems:'center', gap:12, marginBottom:14 }}>
              <div style={{ width:12, height:12, borderRadius:'50%', background:row.color, flexShrink:0 }}/>
              <span style={{ flex:1, fontSize:14, color:'#162d20' }}>{row.s}</span>
              <span style={{ fontFamily:'Instrument Sans', fontWeight:700, fontSize:15 }}>{row.n}</span>
              <span style={{ fontSize:12, color:'#9ca3af', width:36, textAlign:'right' }}>{Math.round(row.n/total*100)}%</span>
            </div>
          ))}
          <div style={{ height:8, borderRadius:4, overflow:'hidden', display:'flex', marginTop:4 }}>
            {statusDist.map(row => (
              <div key={row.s} style={{ flex:row.n, background:row.color, transition:'flex 0.3s' }}/>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

// ─── Usuarios (admin only) ─────────────────────────────────────────────────

function UsuariosPag({ role, data, setData }: { role: Role; data: UserRecord[]; setData: React.Dispatch<React.SetStateAction<UserRecord[]>> }) {
  if (role !== 'admin') return <AccessDenied />
  const [modal, setModal] = useState<null | 'add' | UserRecord>(null)
  const [deleting, setDeleting] = useState<UserRecord | null>(null)
  const save = (u: UserRecord) => setData(d => u.id && d.find(x => x.id===u.id) ? d.map(x => x.id===u.id ? u : x) : [...d, u])
  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:28 }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
            <h1 style={{ fontFamily:'Instrument Sans', fontSize:24, fontWeight:700, color:'#162d20', margin:0, letterSpacing:'-0.5px' }}>Usuarios</h1>
            <span style={{ display:'flex', alignItems:'center', gap:4, background:'#fef3c7', color:'#92400e', fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:20, letterSpacing:'0.04em', textTransform:'uppercase' }}>
              <Ic.Shield /> Solo Admin
            </span>
          </div>
          <p style={{ fontSize:14, color:'#6b8c78', margin:0 }}>Equipo y permisos del sistema</p>
        </div>
        <button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Añadir usuario</button>
      </div>
      <div className="two-col" style={{ display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:16 }}>
        {data.map(u => (
          <Card key={u.id} style={{ display:'flex', alignItems:'center', gap:16, padding:'20px 22px' }}>
            <Avatar initials={u.initials} color={u.color} size={48} />
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:700, fontSize:16, color:'#162d20' }}>{u.name}</div>
              <div style={{ fontSize:13, color:'#6b8c78', marginTop:2 }}>{u.role}</div>
              <div style={{ fontSize:12, color:'#9ca3af', marginTop:4 }}>{u.email}</div>
            </div>
            <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:8 }}>
              <StatusBadge status={u.status} />
              <RowActions onEdit={() => setModal(u)} onDelete={() => setDeleting(u)} />
            </div>
          </Card>
        ))}
      </div>
      {modal && (
        <Modal title={modal==='add' ? 'Añadir usuario' : 'Editar usuario'} onClose={() => setModal(null)}>
          <UserForm initial={modal==='add' ? undefined : modal} onSave={save} onClose={() => setModal(null)} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={deleting.name} onConfirm={() => setData(d => d.filter(x => x.id!==deleting!.id))} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Secuencias ────────────────────────────────────────────────────────────

function SecuenciasPag({ data, setData }: { data: Sequence[]; setData: React.Dispatch<React.SetStateAction<Sequence[]>> }) {
  const [modal, setModal] = useState<null | 'add' | Sequence>(null)
  const [deleting, setDeleting] = useState<Sequence | null>(null)
  const save = (s: Sequence) => setData(d => s.id && d.find(x => x.id===s.id) ? d.map(x => x.id===s.id ? s : x) : [...d, s])
  return (
    <div>
      <PageHeader title="Secuencias" sub="Protocolos y programas de tratamiento"
        action={<button className="btn-primary" style={{ display:'flex', alignItems:'center', gap:8 }} onClick={() => setModal('add')}><Ic.Plus /> Nuevo protocolo</button>} />
      <Card>
        <div className="table-wrap"><table>
          <thead><tr><th>Protocolo</th><th>Categoría</th><th>Sesiones</th><th>Duración</th><th>Ejercicios</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {data.map(s => (
              <tr key={s.id}>
                <td style={{ fontWeight:600, color:'#162d20' }}>{s.name}</td>
                <td><span style={{ background:'#e8f5ee', color:'#2d6a4f', padding:'3px 10px', borderRadius:20, fontSize:12, fontWeight:600 }}>{s.category}</span></td>
                <td style={{ color:'#6b8c78' }}>{s.sessions} ses.</td>
                <td style={{ color:'#6b8c78' }}>{s.duration}</td>
                <td style={{ color:'#6b8c78' }}>{s.exercises} ej.</td>
                <td><StatusBadge status={s.status} /></td>
                <td><RowActions onEdit={() => setModal(s)} onDelete={() => setDeleting(s)} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      {modal && (
        <Modal title={modal==='add' ? 'Nuevo protocolo' : 'Editar protocolo'} onClose={() => setModal(null)}>
          <SequenceForm initial={modal==='add' ? undefined : modal} onSave={save} onClose={() => setModal(null)} />
        </Modal>
      )}
      {deleting && <ConfirmDelete label={deleting.name} onConfirm={() => setData(d => d.filter(x => x.id!==deleting!.id))} onClose={() => setDeleting(null)} />}
    </div>
  )
}

// ─── Configuración ─────────────────────────────────────────────────────────

function ConfiguracionPag({ role }: { role: Role }) {
  const [saved, setSaved] = useState(false)
  const save = () => { setSaved(true); setTimeout(() => setSaved(false), 2500) }
  const [cfgPhone, setCfgPhone] = useState('903441913')
  return (
    <div>
      <PageHeader title="Configuración" sub="Ajustes generales del sistema" />
      {saved && (
        <div style={{ background:'#d1fae5', border:'1.5px solid #6ee7b7', borderRadius:10, padding:'12px 18px', marginBottom:20, display:'flex', alignItems:'center', gap:10, color:'#065f46', fontWeight:600, fontSize:14 }}>
          <Ic.Check /> Cambios guardados correctamente
        </div>
      )}
      <div className="two-col" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 20px' }}>Datos de la clínica</h4>
          <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
            {[{ l:'Nombre de la clínica', v:'FootFisio Gestión Clínica' },{ l:'Correo de contacto', v:'contacto@footfisio.com' },{ l:'Teléfono', v:'' },{ l:'Dirección', v:'Ca. Schell 381, Miraflores 15046' }].map(f => (
              <div key={f.l}>
                <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>{f.l}</label>
                {f.l === 'Teléfono'
                  ? <PhoneInput value={cfgPhone} onChange={setCfgPhone} disabled={role!=='admin'} />
                  : <input type="text" defaultValue={f.v} disabled={role!=='admin'} style={{ opacity:role!=='admin'?0.6:1 }} />}
              </div>
            ))}
            {role==='admin' ? (
              <button className="btn-primary" style={{ width:'fit-content' }} onClick={save}>Guardar cambios</button>
            ) : (
              <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, color:'#6b8c78', background:'#f0f4f1', borderRadius:8, padding:'10px 14px' }}>
                <Ic.Lock /> Solo los administradores pueden modificar estos datos
              </div>
            )}
          </div>
        </Card>
        <Card>
          <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 20px' }}>Preferencias del sistema</h4>
          <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
            <div>
              <label style={{ display:'block', fontSize:13, fontWeight:600, color:'#2d3748', marginBottom:6 }}>Duración por defecto de cita (min)</label>
              <input type="number" defaultValue="50" />
            </div>
            <button className="btn-primary" style={{ width:'fit-content' }} onClick={save}>Guardar preferencias</button>
          </div>
        </Card>
        {role === 'admin' && (
          <Card style={{ gridColumn:'span 2' }}>
            <h4 style={{ fontFamily:'Instrument Sans', fontSize:16, fontWeight:700, color:'#162d20', margin:'0 0 16px' }}>Panel de administración</h4>
            <div className="three-col" style={{ display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:12 }}>
              {[
                { label:'Exportar datos', sub:'Descarga CSV con toda la información' },
                { label:'Restablecer demo', sub:'Vuelve a los datos iniciales' },
                { label:'Logs del sistema', sub:'Registro de actividad reciente' },
              ].map((item, i) => (
                <div key={i} style={{ padding:'16px', background:'#f8fafc', borderRadius:10, border:'1px solid #e2ebe5' }}>
                  <div style={{ fontWeight:600, fontSize:14, color:'#162d20', marginBottom:4 }}>{item.label}</div>
                  <div style={{ fontSize:12, color:'#6b8c78', marginBottom:12 }}>{item.sub}</div>
                  <button className="btn-secondary" style={{ fontSize:12, padding:'6px 14px' }}>Ejecutar</button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}

// ─── Root App ──────────────────────────────────────────────────────────────

function ArquitecturaPag() {
  const [activeTab, setActiveTab] = useState<'mvc' | 'dao' | 'solid' | 'tdd'>('mvc')
  const tabs = [
    { id:'mvc' as const, label:'MVC', number:'01', title:'Modelo–Vista–Controlador', description:'Separa la interfaz, los datos y el flujo de las acciones. En esta aplicación React representa la organización lógica recomendada; la interfaz actual todavía concentra parte de la lógica en App.tsx.', items:[['Modelo','Tipos y reglas del dominio: Patient, Appointment, Payment.'],['Vista','Componentes React que muestran formularios, tablas y paneles.'],['Controlador','Casos de uso que reciben una acción de la vista y llaman a los servicios.']], code:'Vista (React) → Controlador / caso de uso → Modelo y servicio → DAO / repositorio'},
    { id:'dao' as const, label:'DAO', number:'02', title:'Data Access Object', description:'Encapsula cómo se guardan y consultan los datos. La interfaz no debería conocer si los pacientes vienen de una API, una base de datos o almacenamiento local.', items:[['PatientDAO','Define operaciones como listar, buscar, crear y actualizar pacientes.'],['PatientService','Aplica validaciones y reglas antes de guardar.'],['Implementación','Conecta con la API o base de datos. En este prototipo los datos son de ejemplo y viven en el estado de React.']], code:'Componente → PatientService → PatientDAO → API / base de datos'},
    { id:'solid' as const, label:'SOLID', number:'03', title:'Principios SOLID', description:'Cinco principios para mantener el sistema organizado y facilitar cambios sin romper otras funciones.', items:[['S · Responsabilidad única','Cada módulo debe tener un motivo principal para cambiar.'],['O · Abierto/cerrado','Permitir nuevas implementaciones sin modificar el contrato existente.'],['L · Sustitución de Liskov','Una implementación debe poder reemplazar a otra sin alterar el comportamiento esperado.'],['I · Segregación de interfaces','Preferir contratos pequeños y específicos.'],['D · Inversión de dependencias','Los servicios dependen de interfaces, no de detalles concretos de almacenamiento.']], code:'PatientService depende de PatientDAO (contrato), no de una base de datos específica.'},
    { id:'tdd' as const, label:'TDD', number:'04', title:'Test-Driven Development', description:'Desarrollar guiándose por pruebas automatizadas. Primero se define el comportamiento esperado y luego se escribe el código mínimo para cumplirlo.', items:[['1 · Rojo','Escribir una prueba que falle para una regla, por ejemplo validar el teléfono del paciente.'],['2 · Verde','Implementar la solución mínima para que la prueba pase.'],['3 · Refactorizar','Mejorar el diseño manteniendo todas las pruebas en verde.']], code:"describe('PatientService', () => { it('rechaza pacientes sin nombre', () => { expect(() => service.create({ name: '' })).toThrow() }) })"},
  ]
  const current = tabs.find(tab => tab.id === activeTab)!
  return (
    <div style={{ maxWidth:1100, margin:'0 auto' }}>
      <div style={{ marginBottom:24 }}>
        <div style={{ fontSize:11, color:'#2d6a4f', fontWeight:700, letterSpacing:'.12em', textTransform:'uppercase', marginBottom:8 }}>Documentación técnica</div>
        <h1 style={{ fontSize:28, color:'#162d20', margin:'0 0 8px', letterSpacing:'-0.7px' }}>Arquitectura de Software</h1>
        <p style={{ margin:0, color:'#6b7c72', fontSize:14, lineHeight:1.7 }}>Diseño propuesto para evolucionar FootFisio con módulos mantenibles, acceso a datos desacoplado y pruebas automatizadas.</p>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))', gap:14, marginBottom:22 }}>
        {tabs.map(tab => <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{ textAlign:'left', cursor:'pointer', padding:18, borderRadius:14, border:activeTab===tab.id?'1.5px solid #2d6a4f':'1px solid #e1e9e3', background:activeTab===tab.id?'#e8f5ee':'white', color:'#162d20' }}><div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}><span style={{ fontSize:11, fontWeight:800, color:'#2d6a4f' }}>{tab.number} / PRINCIPIO</span><span style={{ fontSize:12, color:'#2d6a4f' }}>↗</span></div><div style={{ fontSize:18, fontWeight:700, marginBottom:6 }}>{tab.label}</div><div style={{ fontSize:12, lineHeight:1.5, color:'#6b7c72' }}>{tab.title}</div></button>)}
      </div>
      <section style={{ background:'white', border:'1px solid #e1e9e3', borderRadius:16, padding:'clamp(18px,3vw,30px)', marginBottom:18 }}>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:12 }}><span style={{ width:42, height:42, display:'grid', placeItems:'center', borderRadius:12, background:'#e8f5ee', color:'#2d6a4f', fontWeight:800 }}>{current.number}</span><div><h2 style={{ margin:0, fontSize:22, color:'#162d20' }}>{current.title}</h2><span style={{ fontSize:12, color:'#718078' }}>Aplicación al sistema FootFisio</span></div></div>
        <p style={{ color:'#52645a', fontSize:14, lineHeight:1.8, margin:'14px 0 22px' }}>{current.description}</p>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:12 }}>
          {current.items.map(([title, description]) => <div key={title} style={{ padding:16, border:'1px solid #e8eee9', borderRadius:12, background:'#fbfdfb' }}><div style={{ fontWeight:700, color:'#24583f', fontSize:14, marginBottom:7 }}>{title}</div><div style={{ fontSize:13, color:'#607067', lineHeight:1.65 }}>{description}</div></div>)}
        </div>
        <div style={{ marginTop:20, padding:18, background:'#162d20', borderRadius:12, color:'#d8f3e4' }}><div style={{ color:'#74c69d', fontSize:10, fontWeight:800, letterSpacing:'.12em', marginBottom:10 }}>EJEMPLO DE FLUJO / CÓDIGO</div><code style={{ fontSize:13, whiteSpace:'pre-wrap', overflowWrap:'anywhere', lineHeight:1.8 }}>{current.code}</code></div>
      </section>
      <section style={{ background:'white', border:'1px solid #e1e9e3', borderRadius:16, padding:22 }}>
        <h3 style={{ color:'#162d20', margin:'0 0 14px', fontSize:17 }}>Estructura de carpetas recomendada</h3>
        <pre style={{ margin:0, padding:16, background:'#f5f8f5', borderRadius:10, color:'#355344', fontSize:12, lineHeight:1.8, overflowX:'auto' }}>{`src/\n  views/          # Vistas y componentes React\n  controllers/    # Coordinación de casos de uso\n  models/         # Tipos y reglas del dominio\n  dao/            # Contratos y acceso a datos\n  services/       # Lógica de negocio\n  tests/          # Pruebas unitarias y de integración`}</pre>
        <p style={{ margin:'14px 0 0', color:'#718078', fontSize:12, lineHeight:1.7 }}>Nota: esta sección documenta la arquitectura objetivo. La aplicación entregada sigue siendo un prototipo React con datos iniciales en memoria; para completar DAO y TDD ejecutables se debe conectar una persistencia real e incorporar un framework de pruebas.</p>
      </section>
    </div>
  )
}

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [authChecking, setAuthChecking] = useState(true)
  const [entryRole, setEntryRole] = useState<EntryRole | null>(null)
  const [showAccessChoice, setShowAccessChoice] = useState(false)
  const [userName, setUserName] = useState('')
  const [userRole, setUserRole] = useState<Role>('therapist')
  const [userEmail, setUserEmail] = useState('')
  const [isLocked, setIsLocked] = useState(false)
  const [page, setPage] = useState<Page>('inicio')
  const [historialFoco, setHistorialFoco] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('reset') || '')

  const [appointments, setAppointments] = useState<Appointment[]>(INIT_APPOINTMENTS)
  const [patients, setPatients] = useState<Patient[]>(INIT_PATIENTS)
  const [payments, setPayments] = useState<Payment[]>(INIT_PAYMENTS)
  const [history, setHistory] = useState<HistoryEntry[]>(INIT_HISTORY)
  const [users, setUsers] = useState<UserRecord[]>(INIT_USERS)
  const [sequences, setSequences] = useState<Sequence[]>(INIT_SEQUENCES)

  const [datosCargados, setDatosCargados] = useState(false)
  const [datosCargaError, setDatosCargaError] = useState(false)
  const [estadoNoco, setEstadoNoco] = useState('Conectando con NocoDB…')

  useEffect(() => {
    let activo = true
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(async response => {
      if (!response.ok) return null
      return response.json()
    }).then(body => {
      if (!activo || !body?.user) return
      setUserName(body.user.name); setUserRole(body.user.role); setUserEmail(body.user.email); setIsLoggedIn(true)
    }).catch(() => {}).finally(() => { if (activo) setAuthChecking(false) })
    return () => { activo = false }
  }, [])

  useEffect(() => {
    if (!isLoggedIn) return
    let activo = true
    setDatosCargaError(false)
    setDatosCargados(false)
    cargarTodo(userRole).then((datos) => {
      if (!activo) return
      if (datos.appointments) setAppointments(datos.appointments as Appointment[])
      if (datos.patients) setPatients(datos.patients as Patient[])
      if (datos.payments) setPayments(datos.payments as Payment[])
      if (datos.history) setHistory(datos.history as HistoryEntry[])
      if (datos.users) setUsers(datos.users as UserRecord[])
      if (datos.sequences) setSequences(datos.sequences as Sequence[])
      nextId = Math.max(nextId, datos.maxId)
      setEstadoNoco(NOCODB_CONFIGURADO ? 'Conectado a NocoDB' : 'Falta configurar NocoDB')
      setDatosCargaError(false)
      setDatosCargados(true)
    }).catch((error) => {
      console.error(error)
      if (!activo) return
      setAppointments([]); setPatients([]); setPayments([]); setHistory([]); setUsers([]); setSequences([])
      setEstadoNoco(`Error de conexión con NocoDB: ${error.message}`)
      setDatosCargaError(true)
      setDatosCargados(true)
    })
    return () => { activo = false }
  }, [isLoggedIn, userRole])

  // Mantiene sincronizadas las agendas de recepción, administración y terapeutas.
  useEffect(() => {
    if (!isLoggedIn || !datosCargados || datosCargaError || !NOCODB_CONFIGURADO) return
    let activo = true
    const actualizarAgenda = async () => {
      try {
        const citas = await refrescarCitasPersistidas()
        if (activo) setAppointments(citas as Appointment[])
      } catch (error) {
        console.warn('No se pudo actualizar la agenda en segundo plano:', error)
      }
    }
    const interval = window.setInterval(actualizarAgenda, 10000)
    window.addEventListener('focus', actualizarAgenda)
    return () => {
      activo = false
      window.clearInterval(interval)
      window.removeEventListener('focus', actualizarAgenda)
    }
  }, [isLoggedIn, datosCargados, datosCargaError, userRole])

  const guardar = <T extends { id: number }>(modulo: Modulo, items: T[], set: (f: (cur: T[]) => T[]) => void) => {
    sincronizar(modulo, items as any).then((mapa) => {
      if (mapa.size) set(cur => cur.map(i => mapa.has(i.id) ? { ...i, id: mapa.get(i.id)! } : i))
      setEstadoNoco('Cambios guardados en NocoDB')
    }).catch((e) => { console.error(e); setEstadoNoco(`No se pudo guardar: ${e.message}`) })
  }
  // El orden importa: usuarios y pacientes primero, porque el resto se vincula a ellos.
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO && userRole === 'admin') guardar('users', users, setUsers) }, [datosCargados, datosCargaError, users, userRole])
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO) guardar('patients', patients, setPatients) }, [datosCargados, datosCargaError, patients])
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO) guardar('appointments', appointments, setAppointments) }, [datosCargados, datosCargaError, appointments])
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO && (userRole === 'admin' || userRole === 'receptionist')) guardar('payments', payments, setPayments) }, [datosCargados, datosCargaError, payments, userRole])
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO && (userRole === 'admin' || userRole === 'therapist')) guardar('history', history, setHistory) }, [datosCargados, datosCargaError, history, userRole])
  useEffect(() => { if (datosCargados && !datosCargaError && NOCODB_CONFIGURADO && (userRole === 'admin' || userRole === 'therapist')) guardar('sequences', sequences, setSequences) }, [datosCargados, datosCargaError, sequences, userRole])

  const handleLogin = (name: string, role: Role, email: string) => {
    setUserName(name); setUserRole(role); setUserEmail(email); setIsLocked(false); setIsLoggedIn(true); setPage('inicio')
  }
  const handleLogout = () => { void fetch('/api/auth/logout', { method:'POST', credentials:'same-origin' }).catch(() => {}); setIsLoggedIn(false); setIsLocked(false); setUserName(''); setUserEmail(''); setDatosCargados(false); setDatosCargaError(false); setAppointments([]); setPatients([]); setPayments([]); setHistory([]); setUsers([]); setSequences([]); setEntryRole(null); setShowAccessChoice(false); setPage('inicio') }

  // Bloqueo automático tras 10 minutos sin actividad
  useEffect(() => {
    if (!isLoggedIn || isLocked) return
    let timer = window.setTimeout(() => setIsLocked(true), INACTIVITY_LOCK_MS)
    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIsLocked(true), INACTIVITY_LOCK_MS)
    }
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click']
    events.forEach(e => window.addEventListener(e, reset, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach(e => window.removeEventListener(e, reset))
    }
  }, [isLoggedIn, isLocked])

  if (resetToken) return <ResetPasswordPage token={resetToken} />
  if (authChecking) return <div style={{ minHeight:'100vh', display:'grid', placeItems:'center', color:'#2d6a4f', fontFamily:'Inter' }}>Verificando sesión segura…</div>
  if (isLoggedIn && !datosCargados) return <div style={{ minHeight:'100vh', display:'grid', placeItems:'center', color:'#2d6a4f', fontFamily:'Inter' }}>Cargando datos autorizados…</div>
  if (isLoggedIn && datosCargaError) return <div style={{ minHeight:'100vh', display:'grid', placeItems:'center', color:'#9b1c1c', fontFamily:'Inter', padding:24, textAlign:'center' }}><div><p>No se pudieron cargar los datos autorizados. No se guardó ningún cambio.</p><button className="btn-primary" onClick={handleLogout}>Cerrar sesión</button></div></div>

  if (!isLoggedIn && !entryRole && showAccessChoice) {
    return <AccessChoice onSelect={setEntryRole} onBack={() => setShowAccessChoice(false)} />
  }
  if (!isLoggedIn && !entryRole) {
    return <LandingPage onBook={() => setEntryRole('patient')} onStaff={() => setShowAccessChoice(true)} onRole={setEntryRole} />
  }
  if (!isLoggedIn && entryRole === 'patient') {
    return <PublicBooking onBack={() => setEntryRole(null)} onBook={async appointment => {
      const response = await fetch('/api/public/appointments', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: appointment.patient, email: appointment.email, phone: appointment.phone, dni: appointment.dni, date: appointment.date, time: appointment.time, treatment: appointment.treatment, specialist: appointment.doctor, privacyAccepted: appointment.privacyAccepted, website: appointment.website }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'No se pudo registrar la solicitud.')
      return { emailSent: body.emailSent === true, appointmentId: body.appointmentId, specialist: body.specialist }
    }} />
  }
  if (!isLoggedIn) return <LoginPage role={entryRole as Role} onLogin={handleLogin} onBack={() => setEntryRole(null)} />

  const today = limaToday()
  const doctorNames = users.filter(u => /fisioterapeuta|therapist/i.test(u.role) && u.status === 'Activo').map(u => u.name)
  const roleAppointments = userRole === 'therapist' ? appointments.filter(appointment => sameDoctor(appointment.doctor, userName)) : appointments
  const todayAppointments = roleAppointments.filter(appointment => !appointment.date || appointment.date === today)
  const urgentRequests = roleAppointments.filter(a => a.status === 'En espera' && (a.date || today) <= today).length
  // El terapeuta solo ve a sus pacientes: los que tienen citas con él o los que lo tienen asignado.
  const visiblePatients = userRole === 'therapist'
    ? patients.filter(p => sameDoctor(p.doctor, userName) || roleAppointments.some(a => a.patient === p.name))
    : patients
  const abrirHistorial = (paciente: string) => { setHistorialFoco(paciente); setPage('historial') }

  const pageContent: Record<Page, React.ReactNode> = {
    login: null,
    inicio: <InicioPag appointments={todayAppointments} onNav={setPage} role={userRole} pendingRequests={roleAppointments.filter(a => a.status === 'En espera').length} urgentRequests={urgentRequests} unclosedCount={roleAppointments.filter(a => porCerrar(a)).length} />,
    agenda: <AgendaPag data={roleAppointments} setData={setAppointments} patients={patients} doctorNames={doctorNames} readOnly={userRole === 'therapist'} role={userRole} onOpenHistorial={userRole === 'receptionist' ? undefined : abrirHistorial} />,
    pacientes: <PacientesPag data={visiblePatients} setData={setPatients} doctorNames={doctorNames} readOnly={userRole === 'therapist'} />,
    historial: <ClinicalRecordsPage focusPatient={historialFoco} />,
    pagos: <PagosPag data={payments} setData={setPayments} patients={patients} />,
    reportes: <ReportesPag role={userRole} appointments={appointments} payments={payments} patients={patients} doctorNames={doctorNames} />,
    usuarios: <UsuariosPag role={userRole} data={users} setData={setUsers} />,
    secuencias: <SecuenciasPag data={sequences} setData={setSequences} />,
    configuracion: <ConfiguracionPag role={userRole} />,
    arquitectura: <ArquitecturaPag />,
  }

  return (
    <>
    {isLocked && <LockScreen userName={userName} userEmail={userEmail} userRole={userRole} onUnlock={() => setIsLocked(false)} onLogout={handleLogout} />}
    <div aria-hidden={isLocked} style={{ display:'flex', minHeight:'100vh', background:'#f0f4f1', visibility: isLocked ? 'hidden' : 'visible' }}>
      <button className="mobile-nav-toggle" onClick={() => setMenuOpen(v => !v)} aria-label="Abrir menú">{menuOpen ? '✕' : '☰'}</button>
      {menuOpen && <div className="app-backdrop" onClick={() => setMenuOpen(false)} />}
      <Sidebar active={page} onNav={(p) => { setPage(p); setMenuOpen(false) }} role={userRole} open={menuOpen} />
      <main className="app-main" style={{ marginLeft:208, flex:1, padding:'28px 32px', minHeight:'100vh', maxWidth:'calc(100vw - 208px)' }}>
        <div className="app-topbar" style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', marginBottom:24, gap:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span title="Estado de sincronización" style={{ fontSize:11, color: estadoNoco.includes('Error') || estadoNoco.includes('No se') ? '#b45309' : '#6b8c78', background:'#e8f5ee', padding:'5px 9px', borderRadius:12 }}>{estadoNoco}</span>
            {userRole === 'admin' && (
              <span style={{ display:'flex', alignItems:'center', gap:4, background:'#fef3c7', color:'#92400e', fontSize:11, fontWeight:700, padding:'4px 10px', borderRadius:20 }}>
                <Ic.Shield /> Administrador
              </span>
            )}
            {userRole === 'therapist' && (
              <span style={{ background:'#e8f5ee', color:'#065f46', fontSize:11, fontWeight:700, padding:'4px 10px', borderRadius:20 }}>Terapeuta</span>
            )}
            {userRole === 'receptionist' && (
              <span style={{ background:'#e0f2fe', color:'#075985', fontSize:11, fontWeight:700, padding:'4px 10px', borderRadius:20 }}>Recepción</span>
            )}
            <span style={{ fontSize:14, color:'#6b8c78' }}>
              Bienvenido, <strong style={{ color:'#162d20' }}>{userName}</strong>
            </span>
          </div>
          <div style={{ width:34, height:34, borderRadius:'50%', background:'#2d6a4f', display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:13, fontWeight:700 }}>
            {userName.charAt(0)}
          </div>
          <button onClick={() => setIsLocked(true)} title="Bloquear sesión" style={{ display:'flex', alignItems:'center', gap:6, fontSize:13, color:'#2d6a4f', background:'#e8f5ee', border:'1.5px solid #b7e4c7', borderRadius:8, padding:'7px 14px', cursor:'pointer', fontFamily:'Inter', fontWeight:600, transition:'all 0.15s' }}>
            <Ic.Lock /> Bloquear
          </button>
          <button onClick={handleLogout} style={{ fontSize:13, color:'#6b8c78', background:'none', border:'1.5px solid #e2ebe5', borderRadius:8, padding:'7px 14px', cursor:'pointer', fontFamily:'Inter', transition:'all 0.15s' }}>
            Cerrar sesión
          </button>
        </div>
        {pageContent[page]}
        <footer className="app-footer" style={{ marginTop:48, paddingTop:20, borderTop:'1px solid #e2ebe5', display:'flex', justifyContent:'space-between', fontSize:12, color:'#9ca3af' }}>
          <span>© 2026 FootFisio · Sistema académico conectado a NocoDB</span>
          <span>Hecho con cuidado, cada día.</span>
        </footer>
      </main>
    </div>
    </>
  )
}

