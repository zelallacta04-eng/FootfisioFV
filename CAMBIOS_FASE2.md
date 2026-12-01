# FootFisio 2.0 — cambios de fase 2

## Implementado en el código

- Inicio de sesión conectado a `POST /api/auth/login`; ya no existen contraseñas de demostración en el cliente.
- Hash PBKDF2-HMAC-SHA256 y verificación en función serverless.
- Sesión firmada HMAC en cookie HttpOnly, Secure y SameSite=Strict, con vencimiento de 8 horas.
- Restauración de sesión, cierre de sesión y reautenticación al desbloquear la pantalla.
- Proxy NocoDB protegido por sesión y matriz de permisos por rol.
- Los módulos se cargan después de autenticar y se cargan según el rol.
- Una base de datos vacía ya no se rellena automáticamente con registros ficticios.
- Se limpia el estado de los módulos al cerrar sesión.
- Se retiran del paquete los archivos `.env`, `.env.local`, `.git` y `node_modules` del ZIP original.

## Validación realizada

- Se comprobó la sintaxis TypeScript/TSX mediante `transpileModule` en los archivos modificados.
- No se pudo completar `npm ci` por timeout del entorno; por eso no se pudo ejecutar una compilación Vite ni pruebas de integración.
- La autenticación requiere configurar Netlify, NocoDB y crear manualmente el primer usuario de la tabla privada siguiendo `AUTENTICACION_Y_ROLES.md` (para Netlify local se usa `.env`, no `.dev.vars`).

## Pendiente antes de producción

- Rate limiting persistente, autorización por paciente/registro, MFA, recuperación de contraseña, revocación de sesiones, auditoría clínica, pruebas automatizadas y revisión de cumplimiento de protección de datos.
