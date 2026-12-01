export type ClinicalRecordInput = {
  pacienteId: number; motivoConsulta: string; antecedentes?: string; alergias?: string;
  medicamentos?: string; diagnostico?: string; objetivos?: string; planTratamiento?: string;
  estado?: 'Activo' | 'Alta' | 'Suspendido'
}
export type EvaluationInput = {
  historiaId: number; fecha?: string; evaDolor: number; movilidad?: string;
  fuerzaMuscular?: string; pruebasFuncionales?: string; observaciones?: string;
}
export type ProgressInput = {
  historiaId: number; fecha?: string; numeroSesion: number; intervencion: string;
  respuestaPaciente?: string; evaDolor?: number; recomendaciones?: string;
}
export type ClinicalActor = { email: string; name: string; role: 'admin' | 'therapist' | 'receptionist' }
