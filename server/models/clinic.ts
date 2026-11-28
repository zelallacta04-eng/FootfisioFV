export type Role = 'admin' | 'therapist' | 'receptionist'
export type PatientInput = {
  nombres: string; apellidos: string; telefono?: string; correo?: string;
  fechaNacimiento?: string; condicion?: string; estado?: 'Activo' | 'Inactivo'
}
export type AppointmentInput = {
  pacienteId: number; especialistaId: number; fechaHora: string;
  duracionMinutos: number; motivo: string;
  estado?: 'Pendiente' | 'Confirmada' | 'Cancelada' | 'Completada'
}
export type SpecialistInput = { nombre: string; correo?: string; telefono?: string; especialidad?: string; estado?: 'Activo' | 'Inactivo' }
export type ClinicUser = { email: string; name: string; role: Role }
