/**
 * Clinical Log Validation Schemas — All 8 Log Types
 *
 * Shared between frontend (form validation) and backend (request validation).
 * Enforces clinical ranges and required fields.
 * occurred_at defaults to NOW — always used for timer calculations.
 */
import { z } from 'zod';

/** Common base fields for all clinical logs */
const baseLogFields = {
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  occurredAt: z.string().datetime().optional(), // Defaults to NOW server-side
  notes: z.string().max(2000).optional(),
};

// ============================================================
// 1. CATHETERIZATION
// ============================================================

export const catheterizationSchema = z.object({
  ...baseLogFields,
  volumeMl: z.number().int().min(0).max(2000),
  catheterType: z.string().max(50).default('intermittent'),
  residualVolumeMl: z.number().int().min(0).max(2000).optional(),
  appearance: z.enum(['clear', 'slightly cloudy', 'cloudy', 'bloody', 'amber', 'dark']).optional(),
  odor: z.enum(['normal', 'foul', 'sweet', 'ammonia']).optional(),
  symptomsNoted: z.boolean().default(false),
});

// ============================================================
// 2. BOWEL ROUTINE
// ============================================================

export const bowelRoutineSchema = z.object({
  ...baseLogFields,
  bristolScale: z.enum(['1','2','3','4','5','6','7']).optional(),
  method: z.enum([
    'digital_stimulation', 'suppository', 'mini_enema',
    'manual_evacuation', 'spontaneous',
  ]),
  result: z.enum(['effective', 'partially_effective', 'ineffective']),
  assistance: z.enum([
    'total_assist', 'maximal_assist', 'moderate_assist',
    'minimal_assist', 'supervision', 'modified_independent', 'independent',
  ]).default('total_assist'),
  durationMinutes: z.number().int().min(1).max(120).optional(),
  complications: z.string().max(500).optional(),
});

// ============================================================
// 3. VITAL SIGNS
// ============================================================

export const vitalSignsSchema = z.object({
  ...baseLogFields,
  bpSystolic: z.number().int().min(40).max(300).optional(),
  bpDiastolic: z.number().int().min(20).max(200).optional(),
  heartRate: z.number().int().min(20).max(250).optional(),
  temperatureC: z.number().min(30.0).max(45.0).optional(),
  spo2: z.number().int().min(50).max(100).optional(),
  respiratoryRate: z.number().int().min(4).max(60).optional(),
  painScore: z.number().int().min(0).max(10).optional(),
  measurementPosition: z.enum(['sitting', 'supine', 'standing']).optional(),
}).refine(
  (data) => data.bpSystolic || data.heartRate || data.temperatureC || data.spo2 || data.respiratoryRate,
  { message: 'At least one vital sign measurement is required' }
);

// ============================================================
// 4. ADL CARE
// ============================================================

export const adlCareSchema = z.object({
  ...baseLogFields,
  careSubtype: z.enum([
    'positioning', 'bathing', 'grooming', 'dressing',
    'skin_inspection', 'oral_hygiene',
  ]),
  assistance: z.enum([
    'total_assist', 'maximal_assist', 'moderate_assist',
    'minimal_assist', 'supervision', 'modified_independent', 'independent',
  ]),
  skinStatus: z.enum([
    'intact', 'redness', 'blanching', 'non_blanching',
    'stage_1', 'stage_2', 'stage_3', 'stage_4', 'unstageable',
  ]).optional(),
  positionChange: z.enum([
    'left_side', 'right_side', 'supine', 'prone', 'elevated',
  ]).optional(),
  durationMinutes: z.number().int().min(1).max(120).optional(),
});

// ============================================================
// 5. INCONTINENCE (Tier 2)
// ============================================================

export const incontinenceSchema = z.object({
  ...baseLogFields,
  incontinenceType: z.enum(['bladder', 'bowel', 'both']),
  severity: z.enum(['small', 'moderate', 'large']),
  containment: z.enum(['pad', 'brief', 'external_device', 'none']).optional(),
});

// ============================================================
// 6. FLUID INTAKE (Tier 2)
// ============================================================

export const fluidIntakeSchema = z.object({
  ...baseLogFields,
  fluidType: z.string().min(1, 'Fluid type required').max(50),
  volumeMl: z.number().int().min(1, 'Volume must be at least 1mL').max(5000),
  route: z.enum(['oral', 'iv', 'tube']).default('oral'),
});

// ============================================================
// 7. NUTRITION (Tier 2)
// ============================================================

export const nutritionSchema = z.object({
  ...baseLogFields,
  mealSlot: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  percentageConsumed: z.number().int().min(0).max(100),
  route: z.enum(['oral', 'tube', 'tpn']).default('oral'),
  supplements: z.string().max(500).optional(),
  dietaryNotes: z.string().max(1000).optional(),
});

// ============================================================
// 8. MEDICATION ADMINISTRATION
// ============================================================

export const medicationAdministrationSchema = z.object({
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  instanceId: z.string().uuid().optional(),
  status: z.enum(['given', 'delayed', 'refused', 'held', 'missed', 'unavailable']),
  doseGiven: z.string().max(100).optional(),
  site: z.string().max(100).optional(),
  exceptionReason: z.string().max(1000).optional(),
  notes: z.string().max(2000).optional(),
}).refine(
  (data) => {
    if (['refused', 'held', 'missed', 'unavailable'].includes(data.status) && !data.exceptionReason) {
      return false;
    }
    return true;
  },
  { message: 'Exception reason required for non-given statuses', path: ['exceptionReason'] }
);

// ============================================================
// Log Correction / Void
// ============================================================

export const logCorrectionSchema = z.object({
  originalLogId: z.string().uuid(),
  correctionReason: z.string().min(1, 'Correction reason required').max(1000),
});

export const logVoidSchema = z.object({
  logId: z.string().uuid(),
  voidReason: z.string().min(1, 'Void reason required').max(1000),
});

// ============================================================
// Exports
// ============================================================

export type CatheterizationInput = z.infer<typeof catheterizationSchema>;
export type BowelRoutineInput = z.infer<typeof bowelRoutineSchema>;
export type VitalSignsInput = z.infer<typeof vitalSignsSchema>;
export type AdlCareInput = z.infer<typeof adlCareSchema>;
export type IncontinenceInput = z.infer<typeof incontinenceSchema>;
export type FluidIntakeInput = z.infer<typeof fluidIntakeSchema>;
export type NutritionInput = z.infer<typeof nutritionSchema>;
export type MedicationAdministrationInput = z.infer<typeof medicationAdministrationSchema>;
