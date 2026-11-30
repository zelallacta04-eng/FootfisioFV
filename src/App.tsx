import ClinicalRecordsPage from './ClinicalRecordsPage'
import { useState, useEffect } from 'react'
import { cargarTodo, sincronizar, NOCODB_CONFIGURADO, type Modulo } from './services/nocodb'

// ─── Types ─────────────────────────────────────────────────────────────────

type Page = 'login' | 'inicio' | 'agenda' | 'pacientes' | 'historial' | 'pagos' | 'reportes' | 'usuarios' | 'secuencias' | 'configuracion' | 'arquitectura'
type Role = 'admin' | 'therapist' | 'receptionist'
type EntryRole = 'patient' | Role
type LoginState = 'idle' | 'success' | 'wrong-password' | 'user-not-found' | 'locked' | 'unavailable'
type AppointmentStatus = 'Atendida' | 'Confirmada' | 'En espera' | 'Cancelada'
type PaymentStatus = 'Pagado' | 'Pendiente' | 'Vencido'
type ActiveStatus = 'Activo' | 'Inactivo'

interface Appointment { id: number; date?: string; time: string; duration: string; patient: string; email?: string; phone?: string; initials: string; color: string; treatment: string; doctor: string; status: AppointmentStatus; privacyAccepted?: boolean; website?: string }
interface Patient { id: number; name: string; initials: string; color: string; age: number; phone: string; email: string; condition: string; doctor: string; status: ActiveStatus; lastVisit: string }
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
function PhoneInput({ value, onChange, required, disabled }: { value: string; onChange: (v: string) => void; required?: boolean; disabled?: boolean }) {
  const incompleto = value.length > 0 && value.length < 9
  return (
    <div>
      <div style={{ position:'relative', opacity: disabled ? 0.6 : 1 }}>
        <span style={{ position:'absolute', left:14, top:'50%', transform:'translateY(-50%)', fontSize:14, fontWeight:600, color:'#456657', pointerEvents:'none' }}>+51</span>
        <input type="text" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{9}" title="Ingresa los 9 dígitos del celular" value={value} disabled={disabled} required={required}
          onChange={e => onChange(soloCelular(e.target.value))} placeholder="999 999 999" style={{ paddingLeft:52 }} />
      </div>
      {incompleto && <span style={{ display:'block', marginTop:5, color:'#b91c1c', fontSize:12 }}>Ingresa los 9 dígitos del celular ({value.length}/9)</span>}
    </div>
  )
}
let nextId = 100
