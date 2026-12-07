# FootFisio 2.0 — Autenticación y autorización (fase 2)

## Qué cambia

- El inicio de sesión ya no compara contraseñas en React ni contiene usuarios/contraseñas de demostración.
- `POST /api/auth/login` valida una cuenta en una tabla privada de autenticación de NocoDB.
- La contraseña se almacena como PBKDF2-HMAC-SHA256 (310 000 iteraciones, sal aleatoria de 16 bytes). Nunca guardar contraseñas en texto plano.
- La sesión es un token HMAC firmado, con duración de 8 horas, guardado en cookie `HttpOnly; Secure; SameSite=Strict`.
- `GET /api/auth/me` restaura sesión y `POST /api/auth/logout` elimina la cookie.
- El proxy de NocoDB exige sesión válida y aplica permisos por tabla y rol. El historial clínico queda limitado a administración y fisioterapeutas; pagos a administración y recepción; usuarios solo se pueden modificar como administrador.
- La aplicación no carga los módulos clínicos antes de autenticar y ya no inserta automáticamente los datos ficticios cuando la base está vacía.

## Tabla privada de autenticación

Crea una tabla independiente en NocoDB llamada `UsuariosAuth` (no reutilices la tabla de datos `Usuarios`) con estas columnas exactas:

| Columna | Tipo | Uso |
|---|---|---|
| `Correo` | Email o texto | Correo único, en minúsculas |
| `Nombre` | Texto | Nombre visible |
| `Rol` | Texto | `admin`, `therapist` o `receptionist` |
| `Estado` | Texto | `Activo` o `Inactivo` |
| `PasswordHash` | Texto largo | Hash generado por el script |

La tabla debe estar disponible solo para el token de servidor. No crear una ruta pública ni incluirla en la lista de tablas de la aplicación.

## Crear el hash de una contraseña

Con Node.js instalado, desde la carpeta del proyecto:

```bash
node scripts/hash-password.mjs
```

Escribe una contraseña larga (mínimo 12 caracteres) y copia el valor `pbkdf2$...` generado en la columna `PasswordHash` del registro de usuario. No guardes la contraseña original en NocoDB ni en archivos del proyecto.

## Variables de entorno en Netlify

Configura como variables privadas del sitio (no como variables públicas del frontend). Para desarrollo local con Netlify CLI, crea `.env` desde `.env.example` (el archivo está excluido de Git) y completa todos los valores. Para el despliegue, configura las mismas variables en Site configuration → Environment variables de Netlify:

- `NOCODB_API_TOKEN`: token de NocoDB con permisos mínimos necesarios.
- `NOCODB_BASE_ID`: ID de la base.
- `NOCODB_UPSTREAM_URL`: `https://app.nocodb.com` (si corresponde a tu instancia).
- `AUTH_USERS_TABLE_ID`: ID de la tabla privada `UsuariosAuth`.
- `AUTH_RESET_TABLE_ID`: ID de la tabla privada `AuthPasswordResets` (necesaria para recuperar contraseñas).
- `BREVO_API_KEY` y `MAIL_FROM_EMAIL`: credenciales del remitente verificado para enviar enlaces de recuperación.
- `SITE_URL`: URL pública de FootFisio para construir el enlace del correo.
- `AUTH_SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres; recomendado 64 bytes aleatorios en hexadecimal. Puedes generarlo con `node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"`.
- `VITE_TABLA_USUARIOS`, `VITE_TABLA_PACIENTES`, `VITE_TABLA_CITAS`, `VITE_TABLA_PAGOS`, `VITE_TABLA_HISTORIAL`, `VITE_TABLA_SECUENCIAS`: IDs reales de las seis tablas de trabajo. Estas variables también se consultan en el servidor para aplicar permisos.
- `VITE_NOCODB_BASE_ID`: ID de la base usada por el frontend.

No reutilices tokens que estuvieron dentro del ZIP anterior: revócalos y genera uno nuevo. No subas `.env`, `.env.local` ni `.dev.vars` al repositorio.

## Desarrollo local

El proxy de datos ya no se ejecuta directamente desde Vite porque eso saltaría la autenticación. Ejecuta las funciones de Netlify junto con Vite:

```bash
npx netlify-cli dev
```

Para Netlify local, coloca las variables en `.env` (ignorado por Git). El archivo `.dev.vars` es una plantilla opcional para Cloudflare Pages/ Wrangler, no para Netlify CLI. No uses `npm run dev` para probar el login integrado: Vite por sí solo no ejecuta las funciones serverless.

## Matriz de permisos aplicada en el proxy

| Tabla | Administrador | Fisioterapeuta | Recepción |
|---|---:|---:|---:|
| Usuarios de trabajo | Lectura/escritura | Lectura | Lectura |
| Pacientes | Sí | Sí | Sí |
| Citas | Sí | Sí | Sí |
| Pagos | Sí | No | Sí |
| Historial clínico | Sí | Sí | No |
| Secuencias | Sí | Sí | No |

## Límites que siguen pendientes antes de usar datos reales

Esta fase es una base de autenticación, no una certificación de seguridad ni una autorización para producción clínica. Antes de producción se debe:

1. Aplicar rate limiting persistente por IP/cuenta en la capa perimetral (la limitación solo en memoria de una función serverless no es suficiente).
2. Añadir recuperación de contraseña segura, invitaciones y gestión de usuarios desde administración.
3. Aplicar autorización por fila: un fisioterapeuta solo debe ver pacientes/citas asignados; hoy los permisos son por tabla.
4. Revisar que el token de NocoDB tenga privilegios mínimos y que la tabla de autenticación no pueda consultarse mediante otros conectores o enlaces compartidos.
5. Añadir auditoría inmutable de lectura/cambios clínicos, revocación de sesiones, MFA para administradores y alertas.
6. Ejecutar pruebas automatizadas de autenticación, autorización, CSRF, expiración y acceso cruzado entre roles.
7. Completar la protección de datos personales y de salud aplicable en Perú, consentimiento, retención, respaldo cifrado y plan de incidentes.
8. Revisar el almacenamiento de datos en frontend: la persistencia actual de los módulos usa sincronización amplia y debe evolucionar a operaciones específicas por registro con controles de autorización por fila.

**No introducir información real de pacientes hasta cerrar estos puntos y realizar una auditoría técnica.**
