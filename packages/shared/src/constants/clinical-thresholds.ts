/**
 * SCI-specific clinical thresholds — per Clinical Logic and Vital Signs specs.
 * These trigger immediate alerts, bypassing standard escalation timing.
 */

/** Autonomic Dysreflexia detection — per Clinical Logic */
export const AD_THRESHOLDS = {
  /** Systolic BP ≥ 150 mmHg = critical alert (injury T6 or above) */
  SYSTOLIC_CRITICAL: 150,
  /** Injury levels at risk for AD: C1-T6 */
  AT_RISK_LEVELS: ['C1','C2','C3','C4','C5','C6','C7','C8','T1','T2','T3','T4','T5','T6'],
} as const;

/** UTI risk pattern — per Clinical Logic */
export const UTI_RISK_INDICATORS = {
  APPEARANCE: 'cloudy',
  ODOR: 'foul',
} as const;

/** Catheter volume thresholds */
export const CATHETER_THRESHOLDS = {
  /** Volume > 500mL triggers retention risk alert */
  HIGH_VOLUME_ML: 500,
  /** Residual > 100mL triggers review */
  HIGH_RESIDUAL_ML: 100,
} as const;

/** Constipation risk */
export const BOWEL_THRESHOLDS = {
  /** Bristol Types 1-2 for > 48h = constipation risk */
  HARD_STOOL_TYPES: [1, 2],
  /** No effective result for > 72h = escalating alert */
  NO_RESULT_CRITICAL_HOURS: 72,
} as const;

/** Pressure injury risk */
export const POSITIONING_THRESHOLDS = {
  /** Missed positioning > 4h = critical alert regardless of configured interval */
  CRITICAL_MISSED_HOURS: 4,
} as const;

/** Vital signs normal ranges (default, configurable per patient) */
export const VITAL_SIGN_DEFAULTS = {
  BP_SYSTOLIC: { low: 90, high: 140 },
  BP_DIASTOLIC: { low: 60, high: 90 },
  HEART_RATE: { low: 60, high: 100 },
  TEMPERATURE_C: { low: 36.1, high: 37.8 },
  SPO2: { low: 95, high: 100 },
  RESPIRATORY_RATE: { low: 12, high: 20 },
  PAIN_SCORE: { low: 0, high: 10 },
} as const;
