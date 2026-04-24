/**
 * Clinical Assessment Validation Schemas
 *
 * ASIA, MAS, PSFS, FIM — structured capture with deterministic scoring.
 * Raw findings + computed scores are both clinical evidence.
 */
import { z } from 'zod';

/** Base assessment fields */
const baseAssessmentFields = {
  patientId: z.string().uuid(),
  admissionId: z.string().uuid(),
  purpose: z.enum(['admission', 'progress', 'discharge', 'reassessment']).optional(),
  clinicalNotes: z.string().max(5000).optional(),
};

// ============================================================
// ASIA Impairment Scale
// ============================================================

export const asiaAssessmentSchema = z.object({
  ...baseAssessmentFields,
  assessmentType: z.literal('ASIA'),
  rawData: z.object({
    grade: z.enum(['A', 'B', 'C', 'D', 'E']),
    sensoryLevelRight: z.string().max(10).optional(),
    sensoryLevelLeft: z.string().max(10).optional(),
    motorLevelRight: z.string().max(10).optional(),
    motorLevelLeft: z.string().max(10).optional(),
    zoneOfPartialPreservation: z.string().max(100).optional(),
    // Light touch scores per dermatome (optional detailed capture)
    lightTouchRight: z.record(z.number().int().min(0).max(2)).optional(),
    lightTouchLeft: z.record(z.number().int().min(0).max(2)).optional(),
    pinPrickRight: z.record(z.number().int().min(0).max(2)).optional(),
    pinPrickLeft: z.record(z.number().int().min(0).max(2)).optional(),
    // Key muscle scores (0-5)
    motorRight: z.record(z.number().int().min(0).max(5)).optional(),
    motorLeft: z.record(z.number().int().min(0).max(5)).optional(),
  }),
});

// ============================================================
// Modified Ashworth Scale (MAS)
// ============================================================

export const masAssessmentSchema = z.object({
  ...baseAssessmentFields,
  assessmentType: z.literal('MAS'),
  rawData: z.object({
    /** muscle group name → MAS score (0, 1, 1.5, 2, 3, 4) */
    scores: z.record(
      z.number().refine(
        (v) => [0, 1, 1.5, 2, 3, 4].includes(v),
        'MAS score must be 0, 1, 1.5 (1+), 2, 3, or 4'
      )
    ),
    position: z.string().max(50).optional(),
    notes: z.string().max(1000).optional(),
  }),
});

// ============================================================
// Penn Spasm Frequency Scale (PSFS)
// ============================================================

export const psfsAssessmentSchema = z.object({
  ...baseAssessmentFields,
  assessmentType: z.literal('PSFS'),
  rawData: z.object({
    score: z.number().int().min(0).max(4),
    observations: z.string().max(1000).optional(),
  }),
  totalScore: z.number().int().min(0).max(4),
});

// ============================================================
// Functional Independence Measure (FIM)
// ============================================================

/** FIM items — 18 items, each scored 1-7 */
const fimItemScore = z.number().int().min(1, 'FIM item: 1 (total assist) to 7 (independent)').max(7);

export const fimAssessmentSchema = z.object({
  ...baseAssessmentFields,
  assessmentType: z.literal('FIM'),
  rawData: z.object({
    // Self-Care (6 items)
    eating: fimItemScore.optional(),
    grooming: fimItemScore.optional(),
    bathing: fimItemScore.optional(),
    dressingUpperBody: fimItemScore.optional(),
    dressingLowerBody: fimItemScore.optional(),
    toileting: fimItemScore.optional(),
    // Sphincter Control (2 items)
    bladderManagement: fimItemScore.optional(),
    bowelManagement: fimItemScore.optional(),
    // Transfers (3 items)
    bedChairWheelchair: fimItemScore.optional(),
    toilet: fimItemScore.optional(),
    tubShower: fimItemScore.optional(),
    // Locomotion (2 items)
    walkWheelchair: fimItemScore.optional(),
    stairs: fimItemScore.optional(),
    // Communication (2 items)
    comprehension: fimItemScore.optional(),
    expression: fimItemScore.optional(),
    // Social Cognition (3 items)
    socialInteraction: fimItemScore.optional(),
    problemSolving: fimItemScore.optional(),
    memory: fimItemScore.optional(),
  }),
  totalScore: z.number().int().min(18).max(126),
});

// ============================================================
// Generic assessment (for future types)
// ============================================================

export const genericAssessmentSchema = z.object({
  ...baseAssessmentFields,
  assessmentType: z.string().min(1).max(50),
  rawData: z.record(z.unknown()),
  totalScore: z.number().optional(),
  scoringVersion: z.string().max(20).optional(),
});

// ============================================================
// Union type for any assessment
// ============================================================

export const clinicalAssessmentSchema = z.discriminatedUnion('assessmentType', [
  asiaAssessmentSchema,
  masAssessmentSchema,
  psfsAssessmentSchema,
  fimAssessmentSchema,
]);

export type AsiaAssessmentInput = z.infer<typeof asiaAssessmentSchema>;
export type MasAssessmentInput = z.infer<typeof masAssessmentSchema>;
export type PsfsAssessmentInput = z.infer<typeof psfsAssessmentSchema>;
export type FimAssessmentInput = z.infer<typeof fimAssessmentSchema>;
export type ClinicalAssessmentInput = z.infer<typeof clinicalAssessmentSchema>;
