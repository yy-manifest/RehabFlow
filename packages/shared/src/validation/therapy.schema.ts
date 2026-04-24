/**
 * Therapy Validation Schemas
 *
 * Programs, exercises, sessions, approvals.
 * CRITICAL: Program approval requires Physiatrist — enforced at API level.
 * Schema validates structure; authority is enforced in middleware + domain.
 */
import { z } from 'zod';

// ============================================================
// Programs
// ============================================================

export const createProgramSchema = z.object({
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  programName: z.string().min(1, 'Program name required').max(200),
  description: z.string().max(5000).optional(),
  goals: z.array(z.string().min(1).max(500)).min(1, 'At least one goal required'),
  precautions: z.string().max(2000).optional(),
  frequencyPerWeek: z.number().int().min(1).max(7).default(3),
  durationWeeks: z.number().int().min(1).max(52).default(4),
  sessionDurationMinutes: z.number().int().min(15).max(180).default(60),
});

export const programApprovalSchema = z.object({
  reason: z.string().max(2000).optional(),
});

export const programRejectionSchema = z.object({
  reason: z.string().min(1, 'Rejection reason is required').max(2000),
});

export const programModificationSchema = z.object({
  reason: z.string().min(1, 'Modification notes required').max(2000),
});

export const programDiscontinueSchema = z.object({
  reason: z.string().min(1, 'Discontinuation reason required').max(2000),
});

// ============================================================
// Exercises
// ============================================================

export const createExerciseSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  category: z.enum([
    'strengthening', 'stretching', 'balance', 'transfer',
    'respiratory', 'mobility', 'coordination', 'other',
  ]),
  targetArea: z.enum([
    'upper_extremity', 'lower_extremity', 'core',
    'respiratory', 'full_body',
  ]).optional(),
  contraindications: z.string().max(1000).optional(),
});

export const programExerciseSchema = z.object({
  exerciseId: z.string().uuid(),
  sets: z.number().int().min(1).max(20).default(3),
  repetitions: z.number().int().min(1).max(100).default(10),
  holdSeconds: z.number().int().min(1).max(120).optional(),
  restSeconds: z.number().int().min(0).max(300).optional(),
  resistance: z.string().max(100).optional(),
  specialInstructions: z.string().max(500).optional(),
  sequenceOrder: z.number().int().min(0).default(0),
});

// ============================================================
// Sessions
// ============================================================

export const scheduleSessionSchema = z.object({
  programId: z.string().uuid(),
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  assignedPhysiotherapist: z.string().uuid(),
  scheduledStart: z.string().datetime('Valid ISO datetime required'),
  scheduledEnd: z.string().datetime('Valid ISO datetime required'),
  sessionType: z.enum([
    'physiotherapy', 'reassessment', 'consultation',
    'mobility_training', 'transfer_training', 'other',
  ]).default('physiotherapy'),
}).refine(
  (data) => new Date(data.scheduledEnd) > new Date(data.scheduledStart),
  { message: 'End time must be after start time', path: ['scheduledEnd'] }
).refine(
  (data) => {
    const durationMin = (new Date(data.scheduledEnd).getTime() - new Date(data.scheduledStart).getTime()) / 60000;
    return durationMin >= 15 && durationMin <= 180;
  },
  { message: 'Session duration must be between 15 and 180 minutes', path: ['scheduledEnd'] }
);

export const generateSessionsSchema = z.object({
  programId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD format'),
});

export const completeSessionSchema = z.object({
  completionNote: z.string().max(5000).optional(),
  progressNotes: z.string().max(5000).optional(),
});

export const cancelSessionSchema = z.object({
  cancellationReason: z.string().min(1, 'Cancellation reason required').max(1000),
});

export const missedSessionSchema = z.object({
  missedReason: z.string().min(1, 'Missed reason required for documentation').max(1000),
});

export const reassignSessionSchema = z.object({
  newTherapistId: z.string().uuid(),
  reason: z.string().max(500).optional(),
});

// ============================================================
// Exports
// ============================================================

export type CreateProgramInput = z.infer<typeof createProgramSchema>;
export type ScheduleSessionInput = z.infer<typeof scheduleSessionSchema>;
export type GenerateSessionsInput = z.infer<typeof generateSessionsSchema>;
export type CompleteSessionInput = z.infer<typeof completeSessionSchema>;
export type CancelSessionInput = z.infer<typeof cancelSessionSchema>;
export type MissedSessionInput = z.infer<typeof missedSessionSchema>;
export type CreateExerciseInput = z.infer<typeof createExerciseSchema>;
