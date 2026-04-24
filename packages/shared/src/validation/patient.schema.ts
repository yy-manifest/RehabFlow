/**
 * Patient Validation Schemas
 *
 * Patient demographics, SCI clinical profile, admission.
 * Clinical profile uses SCI-specific enums and validated ranges.
 */
import { z } from 'zod';

// ============================================================
// Patient Demographics
// ============================================================

export const createPatientSchema = z.object({
  firstName: z.string().min(1, 'Required').max(100),
  lastName: z.string().min(1, 'Required').max(100),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD format'),
  gender: z.string().min(1, 'Required'),
  mrn: z.string().max(50).optional(),
  bloodType: z.enum(['A+','A-','B+','B-','AB+','AB-','O+','O-']).optional(),
  primaryLanguage: z.string().max(10).default('en'),
  emergencyContactName: z.string().max(200).optional(),
  emergencyContactPhone: z.string().max(30).optional(),
  emergencyContactRelation: z.string().max(100).optional(),
  insuranceProvider: z.string().max(200).optional(),
  insurancePolicyNumber: z.string().max(100).optional(),
  allergies: z.array(z.string()).default([]),
  notes: z.string().max(2000).optional(),
});

export const updatePatientSchema = createPatientSchema.partial().omit({ dateOfBirth: true });

// ============================================================
// SCI Clinical Profile
// ============================================================

/** Valid injury levels: C1-C8, T1-T12, L1-L5, S1-S5 */
export const injuryLevelSchema = z.string().regex(
  /^(C[1-8]|T(1[0-2]|[1-9])|L[1-5]|S[1-5])$/,
  'Valid SCI level required (e.g. C5, T4, L1, S2)'
);

export const sciProfileSchema = z.object({
  injuryLevel: injuryLevelSchema,
  injuryRegion: z.enum(['cervical', 'thoracic', 'lumbar', 'sacral']),
  injuryCompleteness: z.enum(['complete', 'incomplete']),
  asiaGrade: z.enum(['A', 'B', 'C', 'D', 'E']),
  dateOfInjury: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  causeOfInjury: z.string().max(500).optional(),
  bladderManagement: z.enum([
    'intermittent_catheterization', 'indwelling_catheter',
    'suprapubic_catheter', 'condom_catheter', 'spontaneous_voiding',
  ]),
  bowelManagement: z.enum([
    'digital_stimulation', 'suppository', 'mini_enema',
    'manual_evacuation', 'spontaneous',
  ]),
  mobilityStatus: z.string().max(500).optional(),
  weightBearingStatus: z.string().max(500).optional(),
  autonomicDysreflexiaRisk: z.boolean().default(false),
  pressureInjuryRisk: z.boolean().default(false),
  fallRisk: z.boolean().default(false),
  dvtRisk: z.boolean().default(false),
  masBaseline: z.number().refine(
    (v) => [0, 1, 1.5, 2, 3, 4].includes(v),
    'MAS must be 0, 1, 1+ (1.5), 2, 3, or 4'
  ).optional(),
  psfsBaseline: z.number().int().min(0).max(4).optional(),
  fimAdmissionScore: z.number().int().min(18).max(126).optional(),
  notes: z.string().max(2000).optional(),
});

// ============================================================
// Admission
// ============================================================

export const createAdmissionSchema = z.object({
  patientId: z.string().uuid(),
  roomId: z.string().uuid().optional(),
  bedLabel: z.string().max(10).optional(),
  transferFrom: z.string().max(200).optional(),
  transferNotes: z.string().max(2000).optional(),
});

export const careConfigurationSchema = z.object({
  catheterizationIntervalMin: z.number().int().min(180).max(360).default(240),
  bowelRoutineIntervalMin: z.number().int().min(1440).max(2880).default(1440),
  vitalSignsIntervalMin: z.number().int().min(240).max(480).default(480),
  positioningIntervalMin: z.number().int().min(120).max(240).default(120),
  bpSystolicHigh: z.number().int().min(100).max(200).default(140),
  bpSystolicCritical: z.number().int().min(130).max(220).default(150),
  bpDiastolicHigh: z.number().int().min(60).max(120).default(90),
  hrLow: z.number().int().min(30).max(80).default(60),
  hrHigh: z.number().int().min(70).max(150).default(100),
  tempHighC: z.number().min(37.0).max(40.0).default(37.8),
  spo2Low: z.number().int().min(85).max(99).default(95),
});

export const dischargeSchema = z.object({
  dischargeReason: z.string().min(1, 'Discharge reason is required').max(500),
  dischargeNotes: z.string().max(5000).optional(),
  dischargeDestination: z.string().max(200).optional(),
  followUpInstructions: z.string().max(5000).optional(),
  confirmWarnings: z.boolean().optional(),
});

// ============================================================
// Room
// ============================================================

export const createRoomSchema = z.object({
  roomName: z.string().min(1, 'Required').max(50),
  defaultBedLabel: z.string().max(10).optional(),
  floor: z.string().max(20).optional(),
  ward: z.string().max(50).optional(),
  notes: z.string().max(500).optional(),
});

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type SciProfileInput = z.infer<typeof sciProfileSchema>;
export type CreateAdmissionInput = z.infer<typeof createAdmissionSchema>;
export type CareConfigurationInput = z.infer<typeof careConfigurationSchema>;
export type DischargeInput = z.infer<typeof dischargeSchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
