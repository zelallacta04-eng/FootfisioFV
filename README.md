# FootFisio — Clínica de fisioterapia + gestión clínica

FootFisio reúne una web pública para pacientes y un panel interno para administrar la clínica. La interfaz está desarrollada con React, TypeScript y Vite; los datos se almacenan en NocoDB Cloud.

## Incluye

### Web pública
- Inicio con presentación de la clínica.
- Secciones de servicios, nosotros, especialistas y contacto.
- Acceso directo a solicitud de cita.
- Diseño adaptable a computadoras, tabletas y móviles.

### Solicitud de citas
- Solicitud sin crear una cuenta.
- Registro de nombre, correo, teléfono, fecha, hora, tratamiento y profesional.
- Validación básica de horarios ocupados para el mismo profesional.
- La cita queda en estado **En espera** hasta que recepción la revise.
- El contacto se incorpora al listado de pacientes si aún no existe.

### Panel interno
- Roles de administrador, terapeuta y recepcionista.
- Inicio, agenda, pacientes, historial, pagos, reportes, usuarios y secuencias.
- Persistencia de los módulos existentes mediante NocoDB.

## Arquitectura

- Frontend: React + TypeScript + Vite.
- Base de datos: NocoDB Cloud.
- API y proxy seguro: Netlify Functions en `netlify/functions/`.
- No utiliza MySQL ni un servidor Express propio.
- El token NocoDB se configura como variable privada del servidor en Netlify; nunca se publica como variable `VITE_`.

> Importante: el proyecto sigue siendo una base académica/prototipo. Antes de usarlo con pacientes reales, completa la revisión de seguridad, autorización individual, auditoría, política de privacidad, copias de seguridad, protección de datos personales y revisión legal aplicable. El texto de consentimiento del formulario no sustituye un aviso de privacidad revisado legalmente.

## Configurar NocoDB Cloud

1. Crea una base en https://app.nocodb.com.
2. Crea las seis tablas descritas en `CONFIGURACION_NOCODB.md`: `Usuarios`, `Pacientes`, `Citas`, `Pagos`, `Historial clínico` y `Secuencias`.
3. Crea un API token de NocoDB con permisos mínimos de lectura y escritura sobre esa base.
4. En Netlify → Site configuration → Environment variables configura los valores del archivo `.env.example`:
   - `VITE_NOCODB_BASE_ID` y `NOCODB_BASE_ID`: ID de la base (no es un secreto).
   - `NOCODB_API_TOKEN`: token privado de NocoDB (secreto; nunca usar prefijo `VITE_`).
   - `AUTH_USERS_TABLE_ID` y `AUTH_SESSION_SECRET`: autenticación privada.
   - `VITE_TABLA_USUARIOS`, `VITE_TABLA_PACIENTES`, `VITE_TABLA_CITAS`, `VITE_TABLA_PAGOS`, `VITE_TABLA_HISTORIAL`, `VITE_TABLA_SECUENCIAS`: IDs de tablas.
   - `CLINICAL_RECORDS_TABLE_ID`, `CLINICAL_EVALUATIONS_TABLE_ID`, `CLINICAL_PROGRESS_TABLE_ID`: tablas clínicas.
   - `NOCODB_UPSTREAM_URL=https://app.nocodb.com` (opcional).
5. Marca como secretos el token y la clave de sesión. Los IDs no son secretos, aunque pueden mantenerse como variables de servidor cuando no se necesitan en el navegador.
6. Vuelve a desplegar para que se apliquen las variables.

Para desarrollo local, copia `.env.example` a `.env` y completa allí las variables de ejemplo. No compartas el archivo completado. Para ejecutar funciones localmente usa `npm run dev:netlify`.

## Publicar en Netlify (plan gratuito)

1. Sube el proyecto a un repositorio de GitHub. No subas `.env`, `.env.local`, `.dev.vars`, tokens ni credenciales.
2. En Netlify selecciona **Add new site → Import an existing project** y conecta el repositorio.
3. Configura:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions` (ya definido en `netlify.toml`).
4. Añade las variables de entorno indicadas en la sección de configuración y despliega.
5. Comprueba `https://TU-SITIO.netlify.app`, el formulario público y las funciones `/api/auth`, `/api/clinic` y `/api/public/appointments`.

No publiques solamente la carpeta `dist` mediante arrastrar y soltar: eso no despliega las funciones del backend. Usa la integración con Git o Netlify CLI para publicar el sitio y sus funciones juntos.

Netlify asignará una dirección gratuita del tipo `nombre-del-sitio.netlify.app`. Puedes cambiar el subdominio desde Site configuration → Domain management, si está disponible.

## Ejecutar localmente

```bash
npm install
cp .env.example .env
# Completa los identificadores públicos de tablas
npm run dev:netlify
```

En Windows PowerShell puedes copiar los archivos con `Copy-Item .env.example .env`. Nunca subas esos archivos a GitHub.

## Cuentas de acceso

No hay contraseñas universales ni cuentas de recepcionista precargadas. Crea las cuentas en la tabla privada `UsuariosAuth` siguiendo `AUTENTICACION_Y_ROLES.md`; utiliza hashes de contraseña y asigna el rol correcto.

## Seguridad y autenticación (FootFisio 2.0)

Consulta [`AUTENTICACION_Y_ROLES.md`](./AUTENTICACION_Y_ROLES.md) para crear la tabla privada de autenticación, generar hashes, configurar secretos y ejecutar las funciones localmente con `npm run dev:netlify`. La app ya no admite las antiguas cuentas ficticias: requiere el endpoint de autenticación configurado.

**No uses datos reales de pacientes todavía.** La autorización por ahora es por tabla/rol, no por paciente asignado. Revisa también `SECURITY.md` y completa las tareas pendientes de rate limiting persistente, auditoría, MFA, revocación de sesiones, pruebas y cumplimiento de protección de datos antes de producción.

## Solicitudes públicas de citas

El formulario público envía la solicitud a `POST /api/public/appointments`. La función valida los datos en el servidor, comprueba el especialista y los conflictos de horario, registra al paciente si no existe por correo y crea la cita en estado `En espera`. La tabla `Citas` debe tener las columnas `Paciente`, `Especialista`, `Fecha y hora`, `Duración`, `Motivo` y `Estado`; la tabla `Pacientes` debe tener `Nombres`, `Apellidos`, `Teléfono`, `Correo`, `Condición` y `Estado`. La tabla `Usuarios` debe contener los especialistas activos con `Nombre`, `Rol` y `Estado`.

Variables privadas necesarias en Netlify:
- `NOCODB_BASE_ID`
- `NOCODB_API_TOKEN`
- `NOCODB_UPSTREAM_URL` (opcional)
- `VITE_TABLA_PACIENTES`
- `VITE_TABLA_CITAS`
- `VITE_TABLA_USUARIOS`

La lista de especialistas se carga desde los usuarios activos de tipo fisioterapeuta. La comprobación de disponibilidad reduce reservas duplicadas, pero NocoDB no ofrece aquí una transacción atómica de reserva. Para una clínica real se debe añadir un mecanismo de bloqueo/cola o una base de datos transaccional y protección antiabuso persistente (rate limit/CAPTCHA). No se debe anunciar confirmación automática: la cita queda pendiente de revisión por recepción.

## Fase 4 — Gestión clínica
Consulta `CONFIGURACION_MODULO_CLINICO.md` para crear las tablas HistoriasClinicas, EvaluacionesClinicas y EvolucionClinica, configurar sus IDs privados en Netlify y conocer los endpoints. No utilizar con datos clínicos reales hasta completar la revisión de seguridad y privacidad descrita en dicho documento.

## Gestión de cuentas de acceso

La administración puede crear cuentas desde **Usuarios → Añadir usuario**. Al crear un integrante, el sistema guarda sus datos de personal en `Usuarios` y crea sus credenciales protegidas en `UsuariosAuth`. Consulta `CONFIGURACION_USUARIOS_AUTH.md` para crear la tabla privada en NocoDB, configurar las variables de Netlify y registrar la primera cuenta administradora.

### Recuperación de contraseña

Para habilitar **¿Olvidaste tu contraseña?** en los accesos de terapeuta, recepcionista y administrador, crea la tabla `AuthPasswordResets` siguiendo `CONFIGURACION_USUARIOS_AUTH.md` y configura `AUTH_RESET_TABLE_ID`, `BREVO_API_KEY`, `MAIL_FROM_EMAIL` y `SITE_URL` como variables privadas del servidor. La función usa Brevo y NocoDB; no expongas sus claves en variables `VITE_`.

## Registro y sincronización de atenciones

Para habilitar el registro de quién marcó una cita como atendida, sigue los pasos de [CONFIGURACION_REGISTRO_ATENCION.md](./CONFIGURACION_REGISTRO_ATENCION.md) y crea la columna **Registro de atención** (tipo texto largo) en la tabla **Citas** de NocoDB.
