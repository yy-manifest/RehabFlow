/**
 * Alert and task enums for the care escalation engine.
 * Canonical escalation: -15min → 0 → +30min → +60min
 */
export enum AlertType {
  CARE_DUE = 'care_due',
  CARE_OVERDUE = 'care_overdue',
  CARE_CRITICAL = 'care_critical',
  ABNORMAL_VITALS = 'abnormal_vitals',
  ABNORMAL_FINDINGS = 'abnormal_findings',
  MEDICATION_OVERDUE = 'medication_overdue',
  MEDICATION_CRITICAL = 'medication_critical',
  APPROVAL_PENDING = 'approval_pending',
  APPROVAL_OVERDUE = 'approval_overdue',
  SESSION_MISSED = 'session_missed',
  BREAK_GLASS_ACTIVATED = 'break_glass_activated',
}

export enum AlertPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  ESCALATED = 'escalated',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
}

export enum TaskType {
  PERFORM_CARE = 'perform_care',
  REVIEW_ABNORMALITY = 'review_abnormality',
  APPROVE_PROGRAM = 'approve_program',
  ACKNOWLEDGE_ALERT = 'acknowledge_alert',
  DOCUMENT_MISSED_CARE = 'document_missed_care',
  REVIEW_BREAK_GLASS = 'review_break_glass',
}

export enum TaskStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  REASSIGNED = 'reassigned',
}

export enum NotificationChannel {
  IN_APP = 'in_app', // Only channel in MVP
}
