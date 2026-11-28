# Fase 4 — Gestión clínica

## Qué incorpora
- Expediente clínico por paciente.
- Antecedentes, alergias, medicamentos, motivo de consulta, diagnóstico, objetivos y plan terapéutico.
- Evaluaciones físicas con escala EVA de 0 a 10, movilidad, fuerza, pruebas funcionales y observaciones.
- Evolución por sesión, intervención, respuesta del paciente, EVA y recomendaciones.
- Pantalla React conectada a la API protegida.
- Restricción de acceso: recepción no puede consultar historias; administración puede consultar todas; el fisioterapeuta solo ve historias cuyo campo `ProfesionalCorreo` coincide con su correo de sesión.

## Tablas que debes crear en NocoDB
Crea tres tablas y guarda sus IDs en variables de entorno privadas de Netlify:

### 1. HistoriasClinicas (`CLINICAL_RECORDS_TABLE_ID`)
- Paciente: relación a la tabla Pacientes (relación a un paciente).
- MotivoConsulta: texto largo.
- Antecedentes: texto largo.
- Alergias: texto largo.
- Medicamentos: texto largo.
- Diagnostico: texto largo.
- Objetivos: texto largo.
- PlanTratamiento: texto largo.
- Estado: texto (Activo, Alta, Suspendido).
- ProfesionalCorreo: texto.
- ProfesionalNombre: texto.
- FechaCreacion: fecha/hora.

### 2. EvaluacionesClinicas (`CLINICAL_EVALUATIONS_TABLE_ID`)
- Historia: relación a HistoriasClinicas.
- Fecha: fecha/hora.
- EVADolor: número entero.
- Movilidad: texto largo.
- FuerzaMuscular: texto largo.
- PruebasFuncionales: texto largo.
- Observaciones: texto largo.
- ProfesionalCorreo: texto.

### 3. EvolucionClinica (`CLINICAL_PROGRESS_TABLE_ID`)
- Historia: relación a HistoriasClinicas.
- Fecha: fecha/hora.
- NumeroSesion: número entero.
- Intervencion: texto largo.
- RespuestaPaciente: texto largo.
- EVADolor: número entero (permitir vacío).
- Recomendaciones: texto largo.
- ProfesionalCorreo: texto.

Usa nombres de columnas exactamente como aparecen arriba. Configura los tres IDs como variables privadas de Netlify y vuelve a desplegar.

## API
- `GET /api/clinical/records`
- `GET /api/clinical/records/:id`
- `POST /api/clinical/records`
- `PATCH /api/clinical/records/:id`
- `GET /api/clinical/evaluations?historiaId=:id`
- `POST /api/clinical/evaluations`
- `GET /api/clinical/progress?historiaId=:id`
- `POST /api/clinical/progress`

Todas las rutas requieren sesión válida. Las historias se asignan al profesional autenticado que las crea. Un administrador puede consultar todas; un fisioterapeuta solo las propias. No se permite cambiar el paciente asociado a una historia ya creada.

## Importante antes de usar con pacientes reales
Esta fase es una implementación inicial y no constituye certificación de seguridad ni cumplimiento normativo. Antes de producción se requieren revisión independiente de seguridad, auditoría inmutable, política de retención, consentimiento informado, cifrado y gestión de documentos, controles de acceso por paciente en todos los módulos, copias de seguridad probadas, monitoreo, pruebas de integración y revisión legal de protección de datos personales aplicable en Perú. No cargar datos reales hasta completar esas verificaciones.
