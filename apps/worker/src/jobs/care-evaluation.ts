/**
 * Care Evaluation Job — BullMQ recurring worker
 *
 * Runs every 5 minutes. For each active tenant:
 * 1. Find all patients with active admissions
 * 2. Evaluate care intervals against latest logs
 * 3. Create/escalate alerts for overdue care
 * 4. Generate tasks and notifications
 *
 * CRITICAL: Uses runPerTenantJob for tenant-scoped transactions.
 * No PHI in Redis payloads.
 */
import { PoolClient } from 'pg';
import { TenantJob } from '../lib/tenant-runner';
import {
  ESCALATION_TIMING,
  AlertType,
  AlertPriority,
  ClinicalRole,
} from '@rehabflow/shared';

/**
 * Main care evaluation function — called per-tenant per cycle.
 */
export async function evaluateTenantCare(
  client: PoolClient,
  tenant: TenantJob
): Promise<void> {
  // Get all patients with active admissions and non-provisional care configs
  const { rows: activePatients } = await client.query(`
    SELECT a.admission_id, a.patient_id, a.activated_at,
           cc.catheterization_interval_min, cc.bowel_routine_interval_min,
           cc.vital_signs_interval_min, cc.positioning_interval_min
    FROM admissions a
    JOIN care_configurations cc ON a.admission_id = cc.admission_id
    WHERE a.status = 'active_care' AND NOT cc.is_provisional
  `);

  for (const patient of activePatients) {
    const now = new Date();
    const activatedAt = new Date(patient.activated_at);

    // Check each interval-driven care type
    const careChecks = [
      {
        type: 'catheterization',
        interval: patient.catheterization_interval_min,
        table: 'catheterization_logs',
        extraWhere: '',
      },
      {
        type: 'bowel_routine',
        interval: patient.bowel_routine_interval_min,
        table: 'bowel_routine_logs',
        extraWhere: '',
      },
      {
        type: 'vital_signs',
        interval: patient.vital_signs_interval_min,
        table: 'vital_signs_logs',
        extraWhere: '',
      },
      {
        type: 'positioning',
        interval: patient.positioning_interval_min,
        table: 'adl_care_logs',
        extraWhere: "AND care_subtype = 'positioning'",
      },
    ];

    for (const care of careChecks) {
      // Get last occurred_at
      const { rows: lastLogs } = await client.query(
        `SELECT occurred_at FROM ${care.table}
         WHERE admission_id = $1 AND NOT is_voided ${care.extraWhere}
         ORDER BY occurred_at DESC LIMIT 1`,
        [patient.admission_id]
      );

      const lastOccurred = lastLogs[0]?.occurred_at
        ? new Date(lastLogs[0].occurred_at)
        : null;

      const baseTime = lastOccurred || activatedAt;
      const nextDue = new Date(baseTime.getTime() + care.interval * 60 * 1000);
      const minutesOverdue = (now.getTime() - nextDue.getTime()) / (60 * 1000);

      // Check if we need to create/escalate alerts
      if (minutesOverdue >= ESCALATION_TIMING.CRITICAL_MINUTES) {
        await upsertAlert(client, patient, care.type, 'care_critical', 'critical', minutesOverdue, nextDue);
      } else if (minutesOverdue >= ESCALATION_TIMING.OVERDUE_MINUTES) {
        await upsertAlert(client, patient, care.type, 'care_overdue', 'high', minutesOverdue, nextDue);
      } else if (minutesOverdue >= ESCALATION_TIMING.DUE_WARNING_MINUTES) {
        await upsertAlert(client, patient, care.type, 'care_due', 'medium', minutesOverdue, nextDue);
      }
    }
  }
}

/**
 * Create or escalate an alert for overdue care.
 */
async function upsertAlert(
  client: PoolClient,
  patient: { admission_id: string; patient_id: string },
  careType: string,
  alertType: string,
  priority: string,
  minutesOverdue: number,
  dueAt: Date
): Promise<void> {
  // Check if active alert already exists for this care type + patient
  const { rows: existing } = await client.query(
    `SELECT alert_id, alert_type, priority FROM alerts
     WHERE patient_id = $1 AND admission_id = $2 AND care_type = $3
       AND status IN ('active', 'acknowledged')
     LIMIT 1`,
    [patient.patient_id, patient.admission_id, careType]
  );

  if (existing.length > 0) {
    // Escalate if priority has increased
    const currentPriority = existing[0].priority;
    const priorityOrder = { low: 0, medium: 1, high: 2, critical: 3 };
    if ((priorityOrder as any)[priority] > (priorityOrder as any)[currentPriority]) {
      await client.query(
        `UPDATE alerts SET alert_type = $1, priority = $2, escalation_level = escalation_level + 1,
         escalated_at = NOW(), updated_at = NOW() WHERE alert_id = $3`,
        [alertType, priority, existing[0].alert_id]
      );

      // Audit escalation
      await client.query(
        `INSERT INTO audit_logs (tenant_id, action, resource_type, resource_id, patient_id, details)
         SELECT current_tenant_id(), 'ALERT_ESCALATED', 'alert', $1, $2, $3`,
        [existing[0].alert_id, patient.patient_id, JSON.stringify({ from: currentPriority, to: priority, careType })]
      );
    }
  } else {
    // Create new alert
    const title = `${careType.replace('_', ' ')} — ${priority === 'critical' ? 'CRITICAL' : priority === 'high' ? 'overdue' : 'due'}`;

    await client.query(
      `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status,
         subcategory, title, care_type, due_at, description)
       SELECT current_tenant_id(), $1, $2, $3::alert_type, $4::alert_priority, 'active',
         $5, $6, $7, $8, $9`,
      [
        patient.patient_id, patient.admission_id, alertType, priority,
        `${careType}_overdue`, title, careType, dueAt,
        `${careType} is ${Math.round(minutesOverdue)} minutes overdue`,
      ]
    );
  }
}
