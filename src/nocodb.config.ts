// El navegador solo conoce el Base ID. El token se guarda como secreto en Cloudflare Pages
// y se inyecta mediante functions/api/nocodb/[[path]].ts (o el proxy de Vite en local).
export const NOCODB_URL = '/api/nocodb'
// El token solo lo maneja el proxy del servidor; nunca el navegador.
export const NOCODB_API_TOKEN = ''

// Los IDs no son secretos. Si hay variable de entorno válida se usa esa;
// si falta o sigue siendo el texto de ejemplo (mXXXXXXXXXXXX), se usa el valor por defecto.
const valido = (v?: string) => (v && !/x{4,}/i.test(v) && !/TU_/i.test(v) ? v : '')

export const NOCODB_BASE_ID = valido(import.meta.env.VITE_NOCODB_BASE_ID) || 'ps7aaxsy6efxfqa'

// IDs de tabla (empiezan con "m"). Se leen de la URL al abrir cada tabla en NocoDB.
export const NOCODB_TABLAS = {
  users: valido(import.meta.env.VITE_TABLA_USUARIOS) || 'msrcxg03ha26sx7',
  patients: valido(import.meta.env.VITE_TABLA_PACIENTES) || 'mlqf74weyevurqj',
  appointments: valido(import.meta.env.VITE_TABLA_CITAS) || 'm48u0ofafewkaep',
  payments: valido(import.meta.env.VITE_TABLA_PAGOS) || 'msury4ogewn24hc',
  history: valido(import.meta.env.VITE_TABLA_HISTORIAL) || 'm1zb0g5jtutpp0z',
  sequences: valido(import.meta.env.VITE_TABLA_SECUENCIAS) || 'myri9vfsvrsup8n',
}
