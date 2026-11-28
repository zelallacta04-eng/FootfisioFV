# Cambios de la Fase 3

Se incorporó una API clínica del lado del servidor con separación MVC:

1. Modelos y contratos: `server/models/clinic.ts`.
2. DAO NocoDB: `server/dao/nocodb.dao.ts`.
3. Servicios de negocio: `server/services/clinic.service.ts`.
4. Controlador HTTP: `server/controllers/clinic.controller.ts`.
5. Función Netlify: `netlify/functions/clinic.mts`.

CRUD implementado en API para pacientes y citas, además de consulta de especialistas. Se valida la existencia de las relaciones paciente/especialista, el rol de fisioterapeuta, los datos de entrada, la duración y el solapamiento de citas al crear.

Se endureció el proxy genérico: ya no permite modificaciones directas de pacientes/citas ni acceso general de fisioterapeutas a las tablas de historial/secuencias. Los cambios deben pasar por endpoints de negocio.

Se añadieron pruebas de controlador ejecutables con `npm test` (4 pruebas pasan en Node 22.16.0).

**Pendiente:** conectar las pantallas actuales de `src/services/nocodb.ts` con `/api/clinic`. Por eso, las pantallas antiguas que todavía intenten modificar directamente Pacientes o Citas mediante `/api/nocodb` recibirán 403 hasta completar esa migración. También falta el vínculo estable entre la cuenta `UsuariosAuth` y la ficha profesional `Usuarios` para permitir al fisioterapeuta ver exclusivamente sus pacientes/citas asignados. No habilitar historias clínicas de producción hasta completar esa autorización por registro.
