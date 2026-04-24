/**
 * Canonical escalation timeline — per System Context §3.1 rule 3.
 * These are absolute and non-negotiable.
 * All values in minutes relative to the due time.
 */
export const ESCALATION_TIMING = {
  /** -15 min: Info reminder to assigned Nurse */
  REMINDER_MINUTES: -15,
  /** 0 min: Yellow warning to Nurse — alert created */
  DUE_WARNING_MINUTES: 0,
  /** +30 min: Red alert → Nurse + Nurse Supervisor */
  OVERDUE_MINUTES: 30,
  /** +60 min: Critical → Nurse Supervisor + Physiatrist */
  CRITICAL_MINUTES: 60,
} as const;

/**
 * Default care intervals in minutes — per System Context §2.3.
 * These are configurable per patient but these are the clinical defaults.
 */
export const DEFAULT_CARE_INTERVALS = {
  /** Catheterization: 3-6h, target ~4h */
  CATHETERIZATION_MINUTES: 240,
  /** Bowel routine: 24-48h */
  BOWEL_ROUTINE_MINUTES: 1440,
  /** Vital signs: 4-8h */
  VITAL_SIGNS_MINUTES: 480,
  /** Positioning / turning: 2-4h */
  POSITIONING_MINUTES: 120,
  /** Medication: per schedule (no default interval) */
} as const;

/** Clinical interval bounds (used for validation) */
export const CARE_INTERVAL_BOUNDS = {
  CATHETERIZATION: { min: 180, max: 360 },  // 3-6 hours
  BOWEL_ROUTINE: { min: 1440, max: 2880 },   // 24-48 hours
  VITAL_SIGNS: { min: 240, max: 480 },        // 4-8 hours
  POSITIONING: { min: 120, max: 240 },         // 2-4 hours
} as const;

/**
 * Physiatrist approval timeouts — per System Context §3.2
 */
export const APPROVAL_TIMEOUTS = {
  /** 24h: Yellow reminder */
  WARNING_HOURS: 24,
  /** 48h: Red overdue alert */
  OVERDUE_HOURS: 48,
  /** 72h: Critical escalation */
  CRITICAL_HOURS: 72,
  /** Auto-expire pending programs after 48h with no action */
  EXPIRY_HOURS: 48,
} as const;

/**
 * Session management
 */
export const SESSION_CONFIG = {
  /** 15-minute idle timeout — per HIPAA requirement */
  IDLE_TIMEOUT_MINUTES: 15,
  /** Sliding refresh every 5 minutes */
  REFRESH_INTERVAL_MINUTES: 5,
  /** Break-glass session max duration */
  BREAK_GLASS_MAX_MINUTES: 60,
} as const;

/**
 * Background job intervals
 */
export const WORKER_INTERVALS = {
  /** Care evaluation job runs every 5 minutes */
  CARE_EVALUATION_MS: 5 * 60 * 1000,
  /** Approval timeout check every 15 minutes */
  APPROVAL_CHECK_MS: 15 * 60 * 1000,
  /** Missed session detection every 10 minutes */
  SESSION_CHECK_MS: 10 * 60 * 1000,
} as const;
