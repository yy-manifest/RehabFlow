/**
 * SCI clinical domain enums — per System Context §2.4
 */

/** ASIA Impairment Scale: A (complete) through E (normal) */
export enum AsiaGrade {
  A = 'A', // Complete — no motor or sensory function in S4-S5
  B = 'B', // Sensory incomplete
  C = 'C', // Motor incomplete (<3/5 muscle grade below level)
  D = 'D', // Motor incomplete (≥3/5 muscle grade below level)
  E = 'E', // Normal function
}

/** Neurological injury level regions */
export enum InjuryRegion {
  CERVICAL = 'cervical',   // C1-C8
  THORACIC = 'thoracic',   // T1-T12
  LUMBAR = 'lumbar',        // L1-L5
  SACRAL = 'sacral',        // S1-S5
}

/** Injury completeness */
export enum InjuryCompleteness {
  COMPLETE = 'complete',
  INCOMPLETE = 'incomplete',
}

/** Bladder management type */
export enum BladderManagement {
  INTERMITTENT_CATHETERIZATION = 'intermittent_catheterization',
  INDWELLING_CATHETER = 'indwelling_catheter',
  SUPRAPUBIC_CATHETER = 'suprapubic_catheter',
  CONDOM_CATHETER = 'condom_catheter',
  SPONTANEOUS_VOIDING = 'spontaneous_voiding',
}

/** Bowel management type */
export enum BowelManagement {
  DIGITAL_STIMULATION = 'digital_stimulation',
  SUPPOSITORY = 'suppository',
  MINI_ENEMA = 'mini_enema',
  MANUAL_EVACUATION = 'manual_evacuation',
  SPONTANEOUS = 'spontaneous',
}

/**
 * Modified Ashworth Scale (MAS): Muscle tone grading.
 * Note: 1+ is stored as 1.5 in the database.
 * Values: 0, 1, 1+ (1.5), 2, 3, 4
 */
export const MAS_VALUES = [0, 1, 1.5, 2, 3, 4] as const;
export type MASValue = (typeof MAS_VALUES)[number];

/**
 * Penn Spasm Frequency Scale (PSFS): 0-4
 */
export const PSFS_VALUES = [0, 1, 2, 3, 4] as const;
export type PSFSValue = (typeof PSFS_VALUES)[number];

/**
 * FIM Score range: 18 (total assist) to 126 (fully independent)
 * 18 items × 1-7 scale
 */
export const FIM_SCORE_MIN = 18;
export const FIM_SCORE_MAX = 126;

/** Break-glass event types */
export enum BreakGlassType {
  CLINICAL = 'clinical',
  ENGINEERING = 'engineering',
}

export enum BreakGlassStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  REVIEWED_APPROPRIATE = 'reviewed_appropriate',
  REVIEWED_DEFICIENT = 'reviewed_deficient',
  REVIEWED_MISUSE = 'reviewed_misuse',
}
