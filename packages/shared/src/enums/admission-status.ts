/**
 * Admission episode lifecycle.
 * intake → admitted → active_care → discharged
 * Activation gates all clinical workflows.
 */
export enum AdmissionStatus {
  INTAKE = 'intake',
  ADMITTED = 'admitted',
  ACTIVE_CARE = 'active_care',
  DISCHARGED = 'discharged',
  CANCELLED = 'cancelled',
}

export enum RoomStatus {
  AVAILABLE = 'available',
  OCCUPIED = 'occupied',
  MAINTENANCE = 'maintenance',
  INACTIVE = 'inactive',
}
