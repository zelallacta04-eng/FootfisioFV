# Publicar FootFisio en Netlify (subdominio gratuito)

## 1. Preparar el proyecto

- Usa la versión ZIP más reciente.
- En tu PC instala Node.js LTS.
- Descomprime el proyecto y abre esa carpeta en VS Code.
- Ejecuta `npm install` y luego `npm test`.
- Copia `.env.example` como `.env` solo para pruebas locales; nunca subas `.env` a GitHub.

## 2. Preparar NocoDB

Crea/configura las tablas `Usuarios`, `Pacientes`, `Citas`, `Pagos`, `Historial clínico`, `Secuencias` y `UsuariosAuth`, además de las tres tablas clínicas de Fase 4. Revisa `CONFIGURACION_NOCODB.md`, `AUTENTICACION_Y_ROLES.md` y `CONFIGURACION_MODULO_CLINICO.md`.

La tabla `Usuarios` debe contener los fisioterapeutas reales con `Nombre`, `Rol` (`Fisioterapeuta`) y `Estado` (`Activo`). El formulario público muestra únicamente los nombres de esos profesionales activos.

## 3. Subir a GitHub

1. Crea un repositorio para FootFisio.
2. Verifica que `.env`, `.env.local`, `.dev.vars`, `node_modules` y `dist` no estén incluidos.
3. Sube el código fuente. No subas tokens, hashes de usuarios ni datos de pacientes.

## 4. Crear el sitio en Netlify

1. Entra a Netlify y selecciona **Add new site → Import an existing project**.
2. Conecta GitHub y selecciona el repositorio FootFisio.
3. Configura build command `npm run build` y publish directory `dist`.
4. La carpeta de funciones `netlify/functions` ya está configurada en `netlify.toml`.
5. En Site configuration → Environment variables, agrega las variables necesarias indicadas en `.env.example` y en los documentos de autenticación/clínica.
6. Mantén `NOCODB_API_TOKEN` y `AUTH_SESSION_SECRET` como secretos del servidor. No crees variables `VITE_NOCODB_API_TOKEN` ni `VITE_AUTH_SESSION_SECRET`.
7. Despliega el sitio.

Netlify asigna una dirección `*.netlify.app`. Puedes cambiar el nombre del subdominio en Domain management si está disponible.

## 5. Comprobar antes de anunciar la web

- Abre la URL `https://tu-sitio.netlify.app` desde un navegador privado y desde un teléfono.
- Comprueba que el formulario obtiene especialistas activos.
- Envía una solicitud de prueba con datos ficticios y verifica que se guarde en NocoDB como `En espera`.
- Confirma que la solicitud aparece en la agenda de recepción tras iniciar sesión.
- Comprueba que un horario ocupado se rechace.
- Prueba login, logout y permisos de cada rol.
- Elimina todos los datos de prueba antes de abrir el sitio al público.

## Límites y seguridad

La solicitud web no confirma la cita automáticamente: recepción debe revisarla. La comprobación de conflictos con NocoDB no es una reserva transaccional; dos envíos simultáneos podrían competir. Antes de uso real añade rate limiting persistente, CAPTCHA/antiabuso, auditoría, verificación de correo, backups probados, aviso de privacidad revisado y una revisión de seguridad independiente. No uses historias clínicas reales hasta cerrar esas tareas.
