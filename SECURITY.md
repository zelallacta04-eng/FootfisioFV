# Seguridad y estado de producción de FootFisio

## Estado actual

Esta entrega es una base de desarrollo y **no está autorizada para almacenar ni tratar datos reales de pacientes**. El inicio de sesión visual anterior era una simulación en el navegador: ocultar pantallas por rol en React no constituye control de acceso. Esta versión limita las cuentas ficticias al modo `npm run dev` y bloquea ese acceso en compilaciones de producción hasta integrar autenticación de servidor.

El proxy NocoDB actual conserva un token del lado servidor, pero todavía no implementa sesiones autenticadas ni autorización por usuario/rol para cada operación. Por ello no debe exponerse públicamente con datos clínicos.

## Acción obligatoria por exposición de secretos

El ZIP original contenía archivos `.env` y `.env.local` con un token de NocoDB. Considera ese token comprometido:

1. Revoca el token anterior en NocoDB.
2. Genera un token nuevo con los permisos mínimos necesarios.
3. Configúralo únicamente como secreto del entorno de ejecución (Cloudflare Pages/Netlify o entorno local privado).
4. No lo copies a `VITE_*`, al frontend, a capturas, ni a repositorios.
5. Revisa y limpia cualquier repositorio remoto e historial donde el secreto pudiera haberse publicado. Revocar el token es necesario aunque se borre el archivo.

## Antes de producción

- Implementar autenticación de servidor con contraseñas hasheadas (Argon2id o bcrypt), sesiones seguras HttpOnly/Secure/SameSite y cierre/revocación.
- Implementar autorización RBAC en cada endpoint, no solo en componentes React.
- Restringir el proxy NocoDB a sesiones autenticadas, módulos permitidos y operaciones permitidas por rol.
- Validar todos los datos en servidor; proteger contra CSRF, XSS, SQL/NoSQL injection, abuso y fuerza bruta.
- Añadir auditoría inmutable de accesos y cambios de historias clínicas.
- Definir retención, consentimiento, copias cifradas y pruebas de restauración.
- Ejecutar pruebas unitarias, integración, seguridad y revisión de dependencias.
- Revisar cumplimiento de la Ley peruana de Protección de Datos Personales y sus normas aplicables antes de operar.

## Variables

Usa `.env.example` como plantilla. Los archivos `.env`, `.env.local`, `.dev.vars` y sus variantes reales están excluidos del paquete y deben permanecer fuera de Git.

## FootFisio 2.0 — autenticación y autorización

La fase 2 agrega login de servidor con PBKDF2 y cookie HttpOnly firmada, y bloquea el proxy NocoDB a usuarios autenticados. Los permisos actuales son por tabla/rol, no por registro o paciente asignado. Falta rate limiting persistente en el perímetro, MFA, recuperación de contraseña, revocación inmediata de sesiones, auditoría inmutable, pruebas de penetración y revisión legal/operativa de datos de salud. No utilizar con pacientes reales hasta cerrar la lista de `AUTENTICACION_Y_ROLES.md`.
