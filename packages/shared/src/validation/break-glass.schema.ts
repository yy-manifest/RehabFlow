/**
 * Break-Glass Validation Schemas
 *
 * Emergency access activation, review, revocation.
 * Clinical break-glass: 60 min max, patient-scoped.
 * Justification minimum 20 characters — becomes audit evidence.
 */
import { z } from 'zod';

export const activateBreakGlassSchema = z.object({
  breakGlassType: z.enum(['clinical', 'engineering']),
  patientId: z.string().uuid().optional(), // Required for clinical type
  justification: z.string()
    .min(20, 'Justification must be at least 20 characters — this becomes part of the immutable audit record')
    .max(5000),
  durationMinutes: z.number().int().min(5).max(60).default(60),
}).refine(
  (data) => {
    if (data.breakGlassType === 'clinical' && !data.patientId) return false;
    return true;
  },
  { message: 'Patient ID required for clinical break-glass', path: ['patientId'] }
);

export const revokeBreakGlassSchema = z.object({
  eventId: z.string().uuid(),
  revokeReason: z.string().min(1).max(1000).optional(),
});

export const reviewBreakGlassSchema = z.object({
  eventId: z.string().uuid(),
  outcome: z.enum(['reviewed_appropriate', 'reviewed_deficient', 'reviewed_misuse']),
  reviewNotes: z.string().min(1, 'Review notes required').max(5000),
});

export type ActivateBreakGlassInput = z.infer<typeof activateBreakGlassSchema>;
export type RevokeBreakGlassInput = z.infer<typeof revokeBreakGlassSchema>;
export type ReviewBreakGlassInput = z.infer<typeof reviewBreakGlassSchema>;
