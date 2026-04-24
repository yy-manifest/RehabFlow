/**
 * Medication Validation Schemas
 *
 * Plan creation, schedules, administration.
 * Plan changes are high-authority events (Physiatrist-owned).
 */
import { z } from 'zod';

export const createMedicationSchema = z.object({
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  medicationName: z.string().min(1, 'Medication name required').max(200),
  genericName: z.string().max(200).optional(),
  dose: z.string().min(1, 'Dose required').max(100),
  route: z.enum([
    'oral', 'iv', 'im', 'subcutaneous', 'topical',
    'rectal', 'inhalation', 'sublingual', 'transdermal', 'other',
  ]),
  frequencyType: z.enum(['scheduled', 'prn', 'stat', 'continuous']),
  schedulePattern: z.object({
    times: z.array(z.string().regex(/^\d{2}:\d{2}$/, 'HH:MM format')).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
    intervalHours: z.number().min(1).max(72).optional(),
  }).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  prnIndication: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
}).refine(
  (data) => {
    if (data.frequencyType === 'prn' && !data.prnIndication) {
      return false;
    }
    return true;
  },
  { message: 'PRN indication required for PRN medications', path: ['prnIndication'] }
);

export const updateMedicationSchema = z.object({
  dose: z.string().max(100).optional(),
  route: z.enum([
    'oral', 'iv', 'im', 'subcutaneous', 'topical',
    'rectal', 'inhalation', 'sublingual', 'transdermal', 'other',
  ]).optional(),
  schedulePattern: z.object({
    times: z.array(z.string()).optional(),
    daysOfWeek: z.array(z.number()).optional(),
    intervalHours: z.number().optional(),
  }).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(2000).optional(),
});

export const discontinueMedicationSchema = z.object({
  reason: z.string().min(1, 'Discontinuation reason required').max(1000),
});

export type CreateMedicationInput = z.infer<typeof createMedicationSchema>;
export type UpdateMedicationInput = z.infer<typeof updateMedicationSchema>;
