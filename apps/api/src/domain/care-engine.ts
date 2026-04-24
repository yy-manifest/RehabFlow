/**
 * Interval-Based Care Engine — Core Clinical Logic
 *
 * The heart of RehabFlow. Calculates when care is due,
 * detects overdue conditions, and triggers escalation.
 *
 * Core Formula: Next Due = Last occurred_at + Configuration Interval
 * First Due:   Next Due = Admission activated_at + Configuration Interval
 *
 * CRITICAL: Always use occurred_at, NEVER documented_at (per Clinical Logic spec)
 */
import { PoolClient } from 'pg';
import {
  ESCALATION_TIMING,
  DEFAULT_CARE_INTERVALS,
  AD_THRESHOLDS,
  CATHETER_THRESHOLDS,
} from '@rehabflow/shared';

export interface CareStatus {
  careType: string;
  patientId: string;
  admissionId: string;
  lastOccurredAt: Date | null;
  nextDueAt: Date;
  intervalMinutes: number;
  minutesUntilDue: number;
  minutesOverdue: number;
  escalationLevel: 'reminder' | 'due' | 'overdue' | 'critical' | 'ok';
}

/**
 * Calculate the next due time for a specific care type.
 */
export function calculateNextDue(
  lastOccurredAt: Date | null,
  admissionActivatedAt: Date,
  intervalMinutes: number
): Date {
  const baseTime = lastOccurredAt || admissionActivatedAt;
  return new Date(baseTime.getTime() + intervalMinutes * 60 * 1000);
}

/**
 * Determine the escalation level based on minutes relative to due time.
 */
export function getEscalationLevel(
  minutesFromDue: number
): 'ok' | 'reminder' | 'due' | 'overdue' | 'critical' {
  if (minutesFromDue >= ESCALATION_TIMING.CRITICAL_MINUTES) return 'critical';
  if (minutesFromDue >= ESCALATION_TIMING.OVERDUE_MINUTES) return 'overdue';
  if (minutesFromDue >= ESCALATION_TIMING.DUE_WARNING_MINUTES) return 'due';
  if (minutesFromDue >= ESCALATION_TIMING.REMINDER_MINUTES) return 'reminder';
  return 'ok';
}

/**
 * Evaluate all care statuses for a single patient.
 * Returns array of care types with their current status.
 */
export async function evaluatePatientCare(
  client: PoolClient,
  patientId: string,
  admissionId: string
): Promise<CareStatus[]> {
  const now = new Date();
  const statuses: CareStatus[] = [];

  // Get care configuration
  const { rows: configs } = await client.query(
    `SELECT * FROM care_configurations
     WHERE admission_id = $1 AND NOT is_provisional`,
    [admissionId]
  );

  if (configs.length === 0) return statuses; // Not yet activated

  const config = configs[0];

  // Get admission activation time
  const { rows: admissions } = await client.query(
    `SELECT activated_at FROM admissions WHERE admission_id = $1`,
    [admissionId]
  );

  if (!admissions[0]?.activated_at) return statuses; // Not yet activated
  const activatedAt = new Date(admissions[0].activated_at);

  // Evaluate each interval-driven care type
  const careTypes = [
    {
      type: 'catheterization',
      interval: config.catheterization_interval_min,
      table: 'catheterization_logs',
    },
    {
      type: 'bowel_routine',
      interval: config.bowel_routine_interval_min,
      table: 'bowel_routine_logs',
    },
    {
      type: 'vital_signs',
      interval: config.vital_signs_interval_min,
      table: 'vital_signs_logs',
    },
    {
      type: 'positioning',
      interval: config.positioning_interval_min,
      table: 'adl_care_logs',
      extraWhere: "AND care_subtype = 'positioning'",
    },
  ];

  for (const care of careTypes) {
    // Get last occurred_at (ALWAYS use occurred_at, never documented_at)
    const { rows: lastLogs } = await client.query(
      `SELECT occurred_at FROM ${care.table}
       WHERE admission_id = $1 AND NOT is_voided ${care.extraWhere || ''}
       ORDER BY occurred_at DESC LIMIT 1`,
      [admissionId]
    );

    const lastOccurred = lastLogs[0]?.occurred_at
      ? new Date(lastLogs[0].occurred_at)
      : null;

    const nextDue = calculateNextDue(lastOccurred, activatedAt, care.interval);
    const minutesFromDue = (now.getTime() - nextDue.getTime()) / (60 * 1000);

    statuses.push({
      careType: care.type,
      patientId,
      admissionId,
      lastOccurredAt: lastOccurred,
      nextDueAt: nextDue,
      intervalMinutes: care.interval,
      minutesUntilDue: -minutesFromDue,
      minutesOverdue: Math.max(0, minutesFromDue),
      escalationLevel: getEscalationLevel(minutesFromDue),
    });
  }

  return statuses;
}

/**
 * Check vital signs for SCI-specific abnormalities.
 * Returns alert triggers if critical values detected.
 */
export function checkVitalSignAlerts(vitals: {
  bp_systolic?: number;
  bp_diastolic?: number;
  heart_rate?: number;
  spo2?: number;
  temperature_c?: number;
}, patientProfile: {
  injury_level: string;
  autonomic_dysreflexia_risk: boolean;
}): { alertType: string; priority: string; details: string }[] {
  const alerts: { alertType: string; priority: string; details: string }[] = [];

  // Autonomic Dysreflexia detection — per Clinical Logic
  if (
    vitals.bp_systolic &&
    vitals.bp_systolic >= AD_THRESHOLDS.SYSTOLIC_CRITICAL &&
    AD_THRESHOLDS.AT_RISK_LEVELS.includes(patientProfile.injury_level)
  ) {
    alerts.push({
      alertType: 'abnormal_vitals',
      priority: 'critical',
      details: `Autonomic Dysreflexia risk: BP ${vitals.bp_systolic} mmHg systolic (≥${AD_THRESHOLDS.SYSTOLIC_CRITICAL}), injury level ${patientProfile.injury_level}`,
    });
  }

  // Low SpO2
  if (vitals.spo2 && vitals.spo2 < 90) {
    alerts.push({
      alertType: 'abnormal_vitals',
      priority: 'critical',
      details: `Critical SpO2: ${vitals.spo2}%`,
    });
  }

  // High temperature
  if (vitals.temperature_c && vitals.temperature_c >= 38.5) {
    alerts.push({
      alertType: 'abnormal_vitals',
      priority: 'high',
      details: `Elevated temperature: ${vitals.temperature_c}°C`,
    });
  }

  return alerts;
}

/**
 * Check catheterization log for UTI risk indicators.
 */
export function checkCatheterAlerts(log: {
  volume_ml: number;
  residual_volume_ml?: number;
  appearance?: string;
  odor?: string;
  symptoms_noted: boolean;
}): { alertType: string; priority: string; details: string }[] {
  const alerts: { alertType: string; priority: string; details: string }[] = [];

  // Retention risk
  if (log.volume_ml > CATHETER_THRESHOLDS.HIGH_VOLUME_ML) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      details: `High catheter volume: ${log.volume_ml}mL (threshold: ${CATHETER_THRESHOLDS.HIGH_VOLUME_ML}mL)`,
    });
  }

  if (log.residual_volume_ml && log.residual_volume_ml > CATHETER_THRESHOLDS.HIGH_RESIDUAL_ML) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      details: `High residual volume: ${log.residual_volume_ml}mL`,
    });
  }

  // UTI risk pattern
  if (log.appearance === 'cloudy' && log.odor === 'foul' && log.symptoms_noted) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      details: 'UTI risk pattern: cloudy appearance + foul odor + symptoms',
    });
  }

  return alerts;
}
