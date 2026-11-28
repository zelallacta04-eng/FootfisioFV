# FootFisio 2.0 — Fase 3: Arquitectura MVC, DAO y API clínica

## Estructura implementada

- `server/models/clinic.ts`: contratos y tipos de dominio.
- `server/dao/nocodb.dao.ts`: acceso a datos NocoDB; token exclusivamente en servidor.
- `server/services/clinic.service.ts`: reglas de negocio, validaciones y relaciones.
- `server/controllers/clinic.controller.ts`: rutas HTTP, permisos por rol y respuestas.
- `netlify/functions/clinic.mts`: composición de dependencias y autenticación de sesión.

El flujo es **HTTP → Controller → Service → DAO → NocoDB**. El frontend no debe llamar directamente a NocoDB para las operaciones cubiertas por esta API.

## Variables obligatorias en Netlify

- `AUTH_SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres.
- `NOCODB_API_TOKEN`: token privado de NocoDB.
- `NOCODB_BASE_ID`: ID de la base.
- `VITE_TABLA_PACIENTES`: ID de la tabla Pacientes.
- `VITE_TABLA_CITAS`: ID de la tabla Citas.
- `VITE_TABLA_USUARIOS`: ID de la tabla Usuarios (fichas de trabajadores).
- `NOCODB_UPSTREAM_URL`: opcional; por defecto `https://app.nocodb.com`.

No publiques el token ni el secreto en variables `VITE_` ni en el repositorio.

## Esquema relacional esperado en NocoDB

### Pacientes
- `Nombres` (texto, obligatorio)
- `Apellidos` (texto, obligatorio)
- `Teléfono` (texto)
- `Correo` (correo/texto)
- `Fecha de nacimiento` (fecha)
- `Condición` (texto)
- `Estado` (texto: Activo/Inactivo)

### Usuarios (ficha profesional)
- `Nombre` (texto)
- `Correo` (correo/texto)
- `Rol` (texto: Administrador/Fisioterapeuta/Recepcionista)
- `Estado` (texto: Activo/Inactivo)
- `Especialidad` (texto, recomendado)

### Citas
- `Paciente` (relación a Pacientes)
- `Especialista` (relación a Usuarios)
- `Fecha y hora` (fecha/hora)
- `Duración` (número; segundos, por compatibilidad con el frontend actual)
- `Motivo` (texto)
- `Estado` (Pendiente/Confirmada/Cancelada/Completada)

Las relaciones se guardan como vínculos NocoDB `{ id }`, no como nombres libres. La API verifica que el paciente y el profesional existan y que el profesional tenga rol fisioterapeuta.

## Endpoints

Todos requieren sesión válida (cookie HttpOnly `footfisio_session`). Base: `/api/clinic`.

| Método | Ruta | Función | Permisos actuales |
|---|---|---|---|
| GET | `/patients` | Listar pacientes | admin, receptionist |
| POST | `/patients` | Crear paciente | admin, receptionist |
| PATCH | `/patients/:id` | Actualizar paciente | admin, receptionist |
| DELETE | `/patients/:id` | Eliminar paciente sin citas activas | admin, receptionist |
| GET | `/appointments` | Listar citas | admin, receptionist |
| POST | `/appointments` | Crear cita y validar solapamiento | admin, receptionist |
| PATCH | `/appointments/:id` | Actualizar cita | admin, receptionist |
| DELETE | `/appointments/:id` | Eliminar cita | admin, receptionist |
| GET | `/specialists` | Listar fisioterapeutas activos | todos los roles autenticados |

### Ejemplo crear paciente

```json
{
  "nombres": "Ana María",
  "apellidos": "Pérez López",
  "telefono": "999888777",
  "correo": "ana@example.com",
  "fechaNacimiento": "1995-04-12",
  "condicion": "Dolor lumbar",
  "estado": "Activo"
}
```

### Ejemplo crear cita

```json
{
  "pacienteId": 12,
  "especialistaId": 4,
  "fechaHora": "2026-12-01T15:00:00.000Z",
  "duracionMinutos": 50,
  "motivo": "Evaluación inicial",
  "estado": "Pendiente"
}
```

## Permisos y límites pendientes antes de producción

- La cuenta de autenticación (`UsuariosAuth`) debe vincularse mediante un identificador estable con la ficha de `Usuarios`; hasta entonces los fisioterapeutas no reciben acceso a historias ni citas de otros profesionales.
- Implementar autorización por paciente asignado y por especialista autenticado, no solo por rol.
- Agregar auditoría inmutable para lectura/cambio de datos clínicos.
- Añadir límites de peticiones, protección anti-fuerza bruta y pruebas automatizadas de seguridad.
- Confirmar los nombres exactos de columnas y los IDs reales de las tablas en el workspace NocoDB antes de probar.
- No eliminar físicamente historias clínicas o pacientes con información vinculada; definir política de retención y desactivación con la clínica.
- Verificar el formato de filtros, paginación y payloads de relación de acuerdo con la versión real de NocoDB usada.

## Nota sobre el frontend

Esta fase agrega una API protegida nueva. Para que las pantallas actuales la utilicen, hay que migrar sus funciones CRUD en `src/services/nocodb.ts` a `fetch('/api/clinic/...')` y adaptar los DTOs. No se ha cambiado automáticamente todo el frontend para evitar romper el flujo actual sin ejecutar una prueba integral contra la base real.

## Pruebas iniciales

Ejecutar `npm test` para las pruebas de permisos y enrutamiento del controlador. Estas son pruebas de contrato del controlador; todavía deben añadirse pruebas unitarias de servicios con DAO simulado, pruebas de integración contra un workspace de prueba NocoDB y pruebas de concurrencia para reservas simultáneas.
