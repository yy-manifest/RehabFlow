/**
 * Eight core clinical log types — per System Context §2.3.
 * All extend BaseLog. All immutable after submission.
 * Corrections create linked new entries.
 */
export enum LogType {
  CATHETERIZATION = 'catheterization',
  BOWEL_ROUTINE = 'bowel_routine',
  INCONTINENCE = 'incontinence',
  FLUID_INTAKE = 'fluid_intake',
  NUTRITION = 'nutrition',
  VITAL_SIGNS = 'vital_signs',
  MEDICATION = 'medication',
  ADL_CARE = 'adl_care',
}

/** Interval-driven log types (trigger due/overdue alerts) */
export const INTERVAL_DRIVEN_LOGS = [
  LogType.CATHETERIZATION,
  LogType.BOWEL_ROUTINE,
  LogType.VITAL_SIGNS,
  LogType.ADL_CARE,
] as const;

/** Event-driven log types (no scheduled interval) */
export const EVENT_DRIVEN_LOGS = [
  LogType.INCONTINENCE,
  LogType.FLUID_INTAKE,
  LogType.NUTRITION,
] as const;

/** Bristol Stool Scale — Types 1-7 */
export enum BristolScale {
  TYPE_1 = 1, // Separate hard lumps
  TYPE_2 = 2, // Sausage-shaped, lumpy
  TYPE_3 = 3, // Sausage with cracks
  TYPE_4 = 4, // Smooth, soft sausage
  TYPE_5 = 5, // Soft blobs
  TYPE_6 = 6, // Fluffy, mushy
  TYPE_7 = 7, // Watery, no solid
}

/** Assistance levels per FIM / ADL documentation */
export enum AssistanceLevel {
  TOTAL_ASSIST = 'total_assist',
  MAXIMAL_ASSIST = 'maximal_assist',
  MODERATE_ASSIST = 'moderate_assist',
  MINIMAL_ASSIST = 'minimal_assist',
  SUPERVISION = 'supervision',
  MODIFIED_INDEPENDENT = 'modified_independent',
  INDEPENDENT = 'independent',
}

/** Medication administration outcomes (eMAR) */
export enum MedicationAdminStatus {
  GIVEN = 'given',
  DELAYED = 'delayed',
  REFUSED = 'refused',
  HELD = 'held',
  MISSED = 'missed',
  UNAVAILABLE = 'unavailable',
}

export enum MedicationFrequencyType {
  SCHEDULED = 'scheduled',
  PRN = 'prn',
  STAT = 'stat',
  CONTINUOUS = 'continuous',
}

export enum MedicationRoute {
  ORAL = 'oral',
  IV = 'iv',
  IM = 'im',
  SUBCUTANEOUS = 'subcutaneous',
  TOPICAL = 'topical',
  RECTAL = 'rectal',
  INHALATION = 'inhalation',
  SUBLINGUAL = 'sublingual',
  TRANSDERMAL = 'transdermal',
  OTHER = 'other',
}
