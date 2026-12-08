// Capa de datos FootFisio <-> NocoDB (API v3)
// Tablas: Usuarios, Pacientes, Citas, Pagos, Historial clínico y Secuencias.

import { NOCODB_URL, NOCODB_BASE_ID, NOCODB_TABLAS } from '../nocodb.config'

export type Modulo = 'users' | 'patients' | 'appointments' | 'payments' | 'history' | 'sequences'
type Item = { id: number; [k: string]: any }
type Fields = Record<string, any>

export const NOCODB_CONFIGURADO = Boolean(NOCODB_BASE_ID)

const TABLAS: Record<Modulo, string> = {
  users: 'Usuarios',
  patients: 'Pacientes',
  appointments: 'Citas',
  payments: 'Pagos',
  history: 'Historial clínico',
  sequences: 'Secuencias',
}

const COLORES = ['#d1fae5', '#dbeafe', '#ede9fe', '#fce7f3', '#fef3c7', '#e0f2fe', '#fce4d6', '#f0fdf4']

// ─── Utilidades ─────────────────────────────────────────────────────────────

const norm = (s: string) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*dra?\.?\s+/i, '').trim().toLowerCase()

const iniciales = (n: string) =>
  n.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()

const color = (id: number) => COLORES[Math.abs(id) % COLORES.length]
const vacioANull = (v: any) => (v === '' || v === undefined ? null : v)
// La clínica trabaja siempre en hora de Lima (UTC-5, sin horario de verano).
const LIMA_OFFSET_MS = 5 * 3600 * 1000
const hoyISO = () => new Date(Date.now() - LIMA_OFFSET_MS).toISOString().slice(0, 10)

// Lo guardado en NocoDB (UTC) -> fecha y hora de Lima para mostrar.
const utcALima = (valor: string) => {
  let v = (valor || '').trim().replace(' ', 'T')
  // Si NocoDB devuelve la fecha sin zona horaria, la tratamos como UTC.
  if (v && !/(Z|[+-]\d{2}:?\d{2})$/.test(v)) v += 'Z'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return { date: '', time: '09:00' }
  const l = new Date(d.getTime() - LIMA_OFFSET_MS).toISOString()
  return { date: l.slice(0, 10), time: l.slice(11, 16) }
}

// Fecha y hora de Lima -> UTC para guardar en NocoDB.
const limaAUtc = (date: string, time: string) =>
  new Date(`${date}T${time}:00-05:00`).toISOString()

function dmyAIso(d: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((d || '').trim())
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return /^\d{4}-\d{2}-\d{2}/.test(d || '') ? d.slice(0, 10) : hoyISO()
}

function isoADmy(iso: any): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function edad(dob: any): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || ''))
  if (!m) return 0
  const hoy = new Date()
  let e = hoy.getFullYear() - +m[1]
  if (hoy.getMonth() + 1 < +m[2] || (hoy.getMonth() + 1 === +m[2] && hoy.getDate() < +m[3])) e--
  return Math.max(e, 0)
}

function idVinculo(v: any): number | undefined {
  const o = Array.isArray(v) ? v[0] : v
  if (o == null) return undefined
  if (typeof o === 'number') return o
  const id = o.id ?? o.Id
  return id == null ? undefined : Number(id)
}

const segundosAMin = (v: any): number => {
  if (typeof v === 'number') return Math.round(v / 60)
  const m = /^(\d+):(\d{2})/.exec(String(v || ''))
  return m ? +m[1] * 60 + +m[2] : 0
}

// ─── Estado interno ─────────────────────────────────────────────────────────

let etiquetasDoctor: string[] = []

export function registrarEtiquetasDoctor(nombres: string[]) {
  etiquetasDoctor = nombres
}

const etiquetaDoctor = (nombre: string) =>
  etiquetasDoctor.find(e => norm(e) === norm(nombre)) || nombre

const idsTabla: Partial<Record<Modulo, string>> =
  Object.fromEntries(Object.entries(NOCODB_TABLAS).filter(([, v]) => v)) as Partial<Record<Modulo, string>>

const pacPorNombre = new Map<string, number>()
const pacNombre = new Map<number, string>()
const usrPorNombre = new Map<string, number>()
const usrNombre = new Map<number, string>()

const remoto: Record<Modulo, Map<number, { hash: string; fields: Fields }>> = {
  users: new Map(),
  patients: new Map(),
  appointments: new Map(),
  payments: new Map(),
  history: new Map(),
  sequences: new Map(),
}

const alias: Record<Modulo, Map<number, number>> = {
  users: new Map(),
  patients: new Map(),
  appointments: new Map(),
  payments: new Map(),
  history: new Map(),
  sequences: new Map(),
}

function reconstruirMapas(pacs: Item[], usrs: Item[]) {
  pacPorNombre.clear()
  pacNombre.clear()
  usrPorNombre.clear()
  usrNombre.clear()

  for (const p of pacs) {
    pacPorNombre.set(norm(p.name), p.id)
    pacNombre.set(p.id, p.name)
  }

  for (const u of usrs) {
    usrPorNombre.set(norm(u.name), u.id)
    usrNombre.set(u.id, u.name)
  }
}

// ─── HTTP ───────────────────────────────────────────────────────────────────

async function request(url: string, init: RequestInit = {}) {
  const r = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })

  const texto = await r.text()
  let body: any = {}

  try {
    body = texto ? JSON.parse(texto) : {}
  } catch {
    // Respuesta vacía
  }

  if (!r.ok) {
    throw new Error(
      `HTTP ${r.status} en ${url.split('?')[0].replace(NOCODB_BASE_ID, 'BASE')}: ${body?.msg || body?.message || body?.error || texto.slice(0, 200)}`
    )
  }

  return body
}

const urlTabla = (m: Modulo) =>
  `${NOCODB_URL}/api/v3/data/${NOCODB_BASE_ID}/${idsTabla[m] ?? encodeURIComponent(TABLAS[m])}/records`

async function resolverTablas() {
  try {
    const r = await request(`${NOCODB_URL}/api/v3/meta/bases/${NOCODB_BASE_ID}/tables`)
    const lista: any[] = r.list ?? r.tables ?? r.records ?? (Array.isArray(r) ? r : [])

    for (const m of Object.keys(TABLAS) as Modulo[]) {
      const t = lista.find(x => norm(x.title ?? x.name) === norm(TABLAS[m]))
      if (t?.id) idsTabla[m] = t.id
    }
  } catch (e) {
    console.warn(
      'No se pudo leer el esquema; se usarán los nombres de tabla.',
      e
    )
  }
}

async function listar(m: Modulo): Promise<any[]> {
  const todas: any[] = []
  let url: string | null = `${urlTabla(m)}?pageSize=100`

  for (let i = 0; url && i < 50; i++) {
    const r: any = await request(url)
    todas.push(...(r.records || []))
    url = r.next || null
  }

  return todas
}

// Pacientes y citas NO se pueden escribir por el proxy de NocoDB (el servidor lo bloquea):
// deben pasar por la API clínica protegida /api/clinic, que valida los datos.
async function clinicaRequest(path: string, init: RequestInit = {}) {
  const response = await fetch(`/api/clinic/${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
  return body.data
}

const idVinculado = (v: any): number | undefined => {
  const n = Number(Array.isArray(v) ? v[0]?.id : v?.id ?? v)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

function aEntradaClinica(m: Modulo, f: Fields): Record<string, unknown> {
  if (m === 'patients') {
    return {
      nombres: f.Nombres,
      apellidos: f.Apellidos ?? '',
      telefono: f['Teléfono'] ?? undefined,
      correo: f.Correo ?? undefined,
      fechaNacimiento: f['Fecha de nacimiento'] ?? undefined,
      condicion: f['Condición'] ?? undefined,
      estado: f.Estado,
    }
  }
  const dur = Number(f['Duración'])
  return {
    pacienteId: idVinculado(f.Paciente),
    especialistaId: idVinculado(f.Especialista),
    fechaHora: f['Fecha y hora'],
    duracionMinutos: Number.isFinite(dur) ? Math.round(dur / 60) : undefined,
    motivo: f.Motivo,
    estado: f.Estado === 'Atendida' ? 'Completada' : f.Estado,
  }
}

const usaApiClinica = (m: Modulo) => m === 'patients' || m === 'appointments'
const rutaClinica = (m: Modulo) => (m === 'patients' ? 'patients' : 'appointments')

async function crear(m: Modulo, fields: Fields): Promise<number> {
  if (usaApiClinica(m)) {
    const creado = await clinicaRequest(rutaClinica(m), {
      method: 'POST',
      body: JSON.stringify(aEntradaClinica(m, fields)),
    })
    const id = creado?.id ?? creado?.Id
    if (id == null) throw new Error(`No se obtuvo el Id al crear en ${TABLAS[m]}`)
    return Number(id)
  }

  const r = await request(urlTabla(m), {
    method: 'POST',
    body: JSON.stringify({ fields }),
  })

  const nuevo = Array.isArray(r?.records) ? r.records[0] : (r?.records ?? r)
  const id = nuevo?.id ?? nuevo?.Id ?? (Array.isArray(r) ? r[0]?.id : undefined)

  if (id == null) throw new Error(`No se obtuvo el Id al crear en ${TABLAS[m]}`)

  return Number(id)
}

const actualizar = (m: Modulo, id: number, fields: Fields) =>
  usaApiClinica(m)
    ? clinicaRequest(`${rutaClinica(m)}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(aEntradaClinica(m, fields)),
      })
    : request(urlTabla(m), {
        method: 'PATCH',
        body: JSON.stringify({ id, fields }),
      })

const eliminar = (m: Modulo, id: number) =>
  usaApiClinica(m)
    ? clinicaRequest(`${rutaClinica(m)}/${id}`, { method: 'DELETE' })
    : request(`${urlTabla(m)}?records=${id}`, { method: 'DELETE' })

// ─── MAPAS: aplicación -> columnas NocoDB ────────────────────────────────────

function vinc(campo: string, id: number | undefined): Fields {
  return id ? { [campo]: [{ id }] } : {}
}

const aFila: Record<Modulo, (i: Item, previo?: Fields) => Fields> = {
  users: u => ({
    Nombre: u.name,
    Correo: vacioANull(u.email),
    'Teléfono': vacioANull(u.phone),
    Rol: u.role,
    Estado: u.status,
  }),

  patients: (p, previo) => {
    const t = String(p.name || '').trim().split(/\s+/)
    const n = t.length >= 4 ? 2 : 1
    const dobPrevio = previo?.['Fecha de nacimiento']
    const dob = dobPrevio && edad(dobPrevio) === p.age
      ? String(dobPrevio).slice(0, 10)
      : `${new Date().getFullYear() - (p.age || 0)}-01-01`

    return {
      Nombres: t.slice(0, n).join(' '),
      Apellidos: t.slice(n).join(' ') || null,
      'Teléfono': vacioANull(p.phone),
      Correo: vacioANull(p.email),
      'Fecha de nacimiento': dob,
      'Condición': vacioANull(p.condition),
      ...(import.meta.env.VITE_PACIENTES_COLUMNA_DNI === 'true' ? { DNI: vacioANull(p.dni) } : {}),
      Estado: p.status,
    }
  },

  appointments: a => {
    const min = parseInt(a.duration) || 50

    return {
      Motivo: a.treatment,
      'Fecha y hora': limaAUtc(a.date || hoyISO(), a.time || '09:00'),
      'Duración': min * 60,
      Estado: a.status,
      ...vinc('Paciente', pacPorNombre.get(norm(a.patient))),
      ...vinc('Especialista', usrPorNombre.get(norm(a.doctor))),
    }
  },

  payments: p => ({
    Concepto: p.concept,
    Monto: p.amount,
    Fecha: dmyAIso(p.date),
    'Método de pago': p.method,
    Estado: p.status,
    ...vinc('Paciente', pacPorNombre.get(norm(p.patient))),
  }),

  history: h => ({
    Diagnóstico: h.diagnosis,
    Observaciones: vacioANull(h.notes),
    Fecha: `${dmyAIso(h.date)}T00:00:00.000Z`,
    'Plan y recomendaciones': vacioANull(h.treatment),
    ...vinc('Paciente', pacPorNombre.get(norm(h.patient))),
    ...vinc('Profesional', usrPorNombre.get(norm(h.doctor))),
  }),

  sequences: s => ({
    Secuencia: s.name,
    Tipo: s.category,
    Estado: s.status,
    'Descripción': `${s.sessions} sesiones · ${s.duration} · ${s.exercises} ejercicios`,
  }),
}

// Operaciones explícitas para cancelación/eliminación de citas. Se escriben
// primero en la API protegida y se actualiza la caché para evitar que la
// sincronización general vuelva a enviar el estado anterior o repita el DELETE.
export async function actualizarEstadoCitaPersistido(cita: Item, estado: string): Promise<void> {
  await clinicaRequest(`appointments/${cita.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ estado }),
  })
  const fields = aFila.appointments({ ...cita, status: estado })
  const known = remoto.appointments.get(cita.id)
  remoto.appointments.set(cita.id, {
    hash: JSON.stringify(fields),
    fields: { ...(known?.fields || {}), Estado: estado, ...fields },
  })
}

export async function marcarCitaAtendidaPersistida(id: number): Promise<void> {
  const result = await clinicaRequest(`appointments/${id}/attend`, { method: 'POST' })
  const known = remoto.appointments.get(id)
  const fields = { ...(known?.fields || {}), Estado: 'Atendida', 'Registro de atención': result?.['Registro de atención'] || known?.fields?.['Registro de atención'] || '' }
  const current = known ? { id, ...deFila.appointments(id, fields) } : null
  if (current) {
    const rowFields = aFila.appointments(current)
    remoto.appointments.set(id, { hash: JSON.stringify(rowFields), fields: { ...fields, ...rowFields } })
  }
}

// Refresca únicamente la agenda desde la API protegida para sincronizar sesiones abiertas.
export async function refrescarCitasPersistidas(): Promise<Item[]> {
  const rows: any[] = (await clinicaRequest('appointments')) || []
  const items = rows.map(({ id, ...fields }) => deFila.appointments(Number(id), fields || {}))
  for (const item of items) {
    const previous = remoto.appointments.get(item.id)
    const fields = { ...(previous?.fields || {}), Estado: item.status, 'Registro de atención': rows.find(r => Number(r.id) === item.id)?.['Registro de atención'] || previous?.fields?.['Registro de atención'] || '' }
    const rowFields = aFila.appointments(item)
    remoto.appointments.set(item.id, { hash: JSON.stringify(rowFields), fields: { ...fields, ...rowFields } })
  }
  return items
}

export async function eliminarCitaPersistida(id: number): Promise<void> {
  await clinicaRequest(`appointments/${id}`, { method: 'DELETE' })
  remoto.appointments.delete(id)
  alias.appointments.delete(id)
}

// ─── MAPAS: columnas NocoDB -> aplicación ───────────────────────────────────

const deFila: Record<Modulo, (id: number, f: Fields) => Item> = {
  users: (id, f) => ({
    id,
    name: f.Nombre ?? '',
    initials: iniciales(f.Nombre ?? ''),
    color: color(id),
    role: f.Rol ?? '',
    email: f.Correo ?? '',
    phone: f['Teléfono'] ?? '',
    status: f.Estado ?? 'Activo',
  }),

  patients: (id, f) => {
    const name = `${f.Nombres ?? ''} ${f.Apellidos ?? ''}`.trim()

    return {
      id,
      name,
      initials: iniciales(name),
      color: color(id),
      age: edad(f['Fecha de nacimiento']),
      phone: f['Teléfono'] ?? '',
      email: f.Correo ?? '',
      condition: f['Condición'] ?? '',
      dni: f.DNI ?? '',
      doctor: '',
      status: f.Estado ?? 'Activo',
      lastVisit: '—',
    }
  },

  appointments: (id, f) => {
    const lima = utcALima(String(f['Fecha y hora'] ?? ''))
    const paciente = pacNombre.get(idVinculo(f.Paciente) ?? -1) ?? ''
    const esp = usrNombre.get(idVinculo(f.Especialista) ?? -1) ?? ''

    return {
      id,
      date: lima.date,
      time: lima.time,
      duration: `${segundosAMin(f['Duración']) || 50} min`,
      patient: paciente,
      initials: iniciales(paciente),
      color: color(idVinculo(f.Paciente) ?? id),
      treatment: f.Motivo ?? '',
      doctor: etiquetaDoctor(esp),
      status: f.Estado === 'Completada' ? 'Atendida' : (f.Estado ?? 'Confirmada'),
      attendedBy: f['Registro de atención'] ?? '',
    }
  },

  payments: (id, f) => ({
    id,
    patient: pacNombre.get(idVinculo(f.Paciente) ?? -1) ?? '',
    concept: f.Concepto ?? '',
    amount: Number(f.Monto) || 0,
    date: isoADmy(f.Fecha),
    status: f.Estado ?? 'Pendiente',
    method: f['Método de pago'] ?? '',
  }),

  history: (id, f) => ({
    id,
    patient: pacNombre.get(idVinculo(f.Paciente) ?? -1) ?? '',
    date: isoADmy(f.Fecha),
    diagnosis: f['Diagnóstico'] ?? '',
    treatment: f['Plan y recomendaciones'] ?? '',
    doctor: etiquetaDoctor(usrNombre.get(idVinculo(f.Profesional) ?? -1) ?? ''),
    session: 1,
    notes: f.Observaciones ?? '',
  }),

  sequences: (id, f) => {
    const d = String(f['Descripción'] ?? '')

    return {
      id,
      name: f.Secuencia ?? '',
      category: f.Tipo ?? '',
      status: f.Estado ?? 'Activo',
      sessions: +(/(\d+)\s*sesiones/.exec(d)?.[1] ?? 8),
      duration: /·\s*([^·]+?)\s*·/.exec(d)?.[1] ?? '45 min',
      exercises: +(/(\d+)\s*ejercicios/.exec(d)?.[1] ?? 6),
    }
  },
}

// ─── CARGA INICIAL ──────────────────────────────────────────────────────────

export async function cargarTodo(
  role: 'admin' | 'therapist' | 'receptionist' = 'admin'
): Promise<Partial<Record<Modulo, Item[]>> & { maxId: number }> {

  if (!NOCODB_CONFIGURADO) {
    return {
      users: [],
      patients: [],
      appointments: [],
      payments: [],
      history: [],
      sequences: [],
      maxId: 0,
    }
  }

  if (role === 'admin') await resolverTablas()

  // Cierra solas las solicitudes "En espera" cuya hora ya pasó (sin avisar al paciente).
  // Si falla, no debe impedir que el panel cargue.
  if (role === 'admin' || role === 'receptionist') {
    try { await clinicaRequest('appointments/close-expired', { method: 'POST' }) } catch { /* se reintenta en la próxima carga */ }
  }

  const filas = {} as Record<Modulo, any[]>

  // Cada rol consulta solamente las tablas permitidas.
  const permitidos: Modulo[] = [
    ...(role === 'admin' || role === 'therapist'
      ? ['history' as Modulo, 'sequences' as Modulo]
      : []),

    ...(role === 'admin' || role === 'receptionist'
      ? ['patients' as Modulo, 'appointments' as Modulo, 'payments' as Modulo]
      : []),

    ...(role === 'admin'
      ? ['users' as Modulo]
      : []),
  ]

  // Consultar únicamente las tablas autorizadas.
  for (const m of permitidos) {
    try {
      filas[m] = await listar(m)
    } catch (e: any) {
      throw new Error(`Tabla ${TABLAS[m]}: ${e.message}`)
    }
  }

  // El fisioterapeuta consulta (solo lectura) pacientes y SUS citas por la API clínica,
  // porque el proxy de NocoDB no le da acceso a esas tablas.
  if (role === 'therapist') {
    for (const [m, ruta] of [['patients', 'patients'], ['appointments', 'appointments']] as const) {
      try {
        const lista: any[] = (await clinicaRequest(ruta)) || []
        filas[m] = lista.map(({ id, ...fields }) => ({ id, fields }))
      } catch (e: any) {
        throw new Error(`Tabla ${TABLAS[m]}: ${e.message}`)
      }
    }
  }

  // Los usuarios no administradores reciben especialistas autorizados,
  // nunca la tabla completa de Usuarios.
  if (role !== 'admin') {
    try {
      const response = await fetch('/api/clinic/specialists', {
        credentials: 'same-origin',
      })

      const body: any = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(body?.error || `HTTP ${response.status}`)
      }

      filas.users = (body.data || []).map((u: any) => ({
        id: Number(u.id),
        fields: {
          Nombre: u.nombre || '',
          Correo: u.correo || '',
          Rol: 'Fisioterapeuta',
          Estado: u.estado || 'Activo',
        },
      }))
    } catch (e: any) {
      throw new Error(
        `No se pudieron cargar los especialistas autorizados: ${e.message}`
      )
    }
  }

  for (const m of Object.keys(TABLAS) as Modulo[]) {
    if (!filas[m]) filas[m] = []
  }

  const datos: Partial<Record<Modulo, Item[]>> = {}

  datos.users = filas.users.map(r => deFila.users(r.id, r.fields || {}))
  datos.patients = filas.patients.map(r => deFila.patients(r.id, r.fields || {}))

  reconstruirMapas(datos.patients, datos.users)

  for (const m of ['appointments', 'payments', 'history', 'sequences'] as Modulo[]) {
    datos[m] = filas[m].map(r => deFila[m](r.id, r.fields || {}))
  }

  if (
    filas.appointments.some(r => r.fields?.Paciente === undefined) &&
    filas.appointments.length
  ) {
    console.warn(
      'Citas: la API no devolvió el campo de vínculo "Paciente"; los nombres de paciente aparecerán vacíos.'
    )
  }

  // Campos derivados: sesión, última visita y especialista habitual.
  const hist = datos.history!.slice().sort(
    (a, b) =>
      dmyAIso(a.date).localeCompare(dmyAIso(b.date)) || a.id - b.id
  )

  const contador = new Map<string, number>()

  for (const h of hist) {
    const k = norm(h.patient)
    contador.set(k, (contador.get(k) || 0) + 1)
    h.session = contador.get(k)!
  }

  for (const p of datos.patients!) {
    const k = norm(p.name)
    const ult = hist.filter(h => norm(h.patient) === k).pop()

    if (ult) p.lastVisit = ult.date

    const cita = datos.appointments!
      .filter(a => norm(a.patient) === k)
      .sort((a, b) =>
        `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)
      )
      .pop()

    if (cita) p.doctor = cita.doctor
  }

  // Estado remoto: no marcar como vacías las tablas no autorizadas.
  for (const m of Object.keys(TABLAS) as Modulo[]) {
    remoto[m].clear()
    alias[m].clear()

    const lecturaClinica = role === 'therapist' && (m === 'patients' || m === 'appointments')
    if (!permitidos.includes(m) && !lecturaClinica && !(m === 'users' && role !== 'admin')) {
      continue
    }

    for (const it of datos[m]!) {
      remoto[m].set(it.id, {
        hash: JSON.stringify(aFila[m](it)),
        fields: filas[m].find(r => r.id === it.id)?.fields || {},
      })
    }
  }

  const maxId = Math.max(
    0,
    ...([...permitidos, ...(role !== 'admin' ? ['users' as Modulo] : []), ...(role === 'therapist' ? ['patients' as Modulo, 'appointments' as Modulo] : [])])
      .flatMap(m => datos[m]!.map(i => i.id))
  )

  return { ...datos, maxId }
}

// ─── SINCRONIZACIÓN: crear / actualizar / borrar ─────────────────────────────

let cola: Promise<unknown> = Promise.resolve()

export function sincronizar(
  modulo: Modulo,
  items: Item[]
): Promise<Map<number, number>> {

  const tarea = cola.catch(() => undefined).then(async () => {
    const mapa = new Map<number, number>()
    const vistos = new Set<number>()
    const finales: Item[] = []

    for (const original of items) {
      const idActual = alias[modulo].get(original.id) ?? original.id
      const it = { ...original, id: idActual }
      const known = remoto[modulo].get(idActual)
      const fields = aFila[modulo](it, known?.fields)
      const hash = JSON.stringify(fields)

      try {
        if (!known) {
          const nuevoId = await crear(modulo, fields)

          remoto[modulo].set(nuevoId, { hash, fields })
          alias[modulo].set(original.id, nuevoId)
          mapa.set(original.id, nuevoId)

          vistos.add(nuevoId)
          finales.push({ ...it, id: nuevoId })
        } else {
          if (known.hash !== hash) {
            await actualizar(modulo, idActual, fields)

            remoto[modulo].set(idActual, {
              hash,
              fields: { ...known.fields, ...fields },
            })
          }

          vistos.add(idActual)
          finales.push(it)
        }
      } catch (e: any) {
        throw new Error(`Tabla ${TABLAS[modulo]}: ${e.message}`)
      }
    }

    for (const id of [...remoto[modulo].keys()]) {
      if (!vistos.has(id)) {
        try {
          await eliminar(modulo, id)
        } catch (e: any) {
          throw new Error(`Tabla ${TABLAS[modulo]}: ${e.message}`)
        }

        remoto[modulo].delete(id)
      }
    }

    if (modulo === 'patients') {
      pacPorNombre.clear()
      pacNombre.clear()

      for (const p of finales) {
        pacPorNombre.set(norm(p.name), p.id)
        pacNombre.set(p.id, p.name)
      }
    }

    if (modulo === 'users') {
      usrPorNombre.clear()
      usrNombre.clear()

      for (const u of finales) {
        usrPorNombre.set(norm(u.name), u.id)
        usrNombre.set(u.id, u.name)
      }
    }

    return mapa
  })

  cola = tarea
  return tarea
}
