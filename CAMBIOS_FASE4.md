# Cambios de Fase 4 — Gestión clínica

- Se agregó el módulo visual `ClinicalRecordsPage` conectado a `/api/clinical`.
- Se implementaron expedientes clínicos, evaluaciones físicas y evolución por sesión.
- Se incorporó control de acceso por profesional: el fisioterapeuta solo consulta expedientes asignados a su correo; administración consulta todos.
- Se habilitó para fisioterapeutas una lectura limitada de identificador y nombre de pacientes para seleccionar el paciente de su expediente.
- Recepción no puede acceder a historias clínicas.
- Se agregaron validaciones de fechas, longitud de textos, número de sesión y EVA (0–10).
- Se agregaron cuatro pruebas unitarias de servicio clínico.
- Se documentó el esquema de las tres tablas que se deben crear en NocoDB.

## Verificación
`npm test`: 8 pruebas aprobadas.
La compilación completa de Vite/TypeScript no pudo verificarse en este entorno porque `npm ci` no terminó antes del límite de tiempo y faltan dependencias locales. Ejecutar `npm ci`, `npm test` y `npm run build` en el equipo de desarrollo antes de desplegar.
