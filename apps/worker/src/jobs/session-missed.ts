/**
 * Missed Session Detection Worker
 *
 * Runs every 10 minutes. For each active tenant:
 * 1. Find sessions past scheduled end time with no actual_start
 * 2. Mark as missed with system reason
 * 3. Create alerts for missed sessions
 * 4. Notify assigned therapist + nurse supervisor
 *
 * Per spec: Missed sessions generate high-priority alerts
 * and appear in the patient timeline.
 */
import { PoolClient } from 'pg';
import { TenantJob } from '../lib/tenant-runner';

/**
 * Detect and flag missed sessions per tenant.
 * Grace period: 30 minutes after scheduled end.
 */
export async function detectMissedSessions(
  client: PoolClient,
  tenant: TenantJob
): Promise<void> {
  // Find sessions that are past their end time + 30 min grace, still "scheduled"
  const { rows: missedSessions } = await client.query(`
    SELECT ps.session_id, ps.patient_id, ps.admission_id,
           ps.assigned_physiotherapist, ps.scheduled_start, ps.scheduled_end,
           ps.program_id,
           p.first_name, p.last_name,
           pp.program_name
    FROM program_sessions ps
    JOIN patients p ON ps.patient_id = p.patient_id
    LEFT JOIN physiotherapy_programs pp ON ps.program_id = pp.program_id
    WHERE ps.status = 'scheduled'
      AND ps.scheduled_end < NOW() - INTERVAL '30 minutes'
      AND ps.actual_start IS NULL
  `);

  for (const session of missedSessions) {
    // Mark as missed
    await client.query(
      `UPDATE program_sessions
       SET status = 'missed',
           missed_reason = 'Auto-detected: session not started within 30 minutes of scheduled end',
           last_updated_by = assigned_physiotherapist,
           updated_at = NOW()
       WHERE session_id = $1`,
      [session.session_id]
    );

    // Create alert
    await client.query(
      `INSERT INTO alerts (
        tenant_id, patient_id, admission_id, alert_type, priority,
        status, title, description, care_type
      ) SELECT
        current_tenant_id(), $1, $2, 'session_missed', 'high', 'active',
        $3, $4, 'therapy'`,
      [
        session.patient_id,
        session.admission_id,
        `Therapy session missed: ${session.first_name} ${session.last_name}`,
        `${session.program_name || 'Therapy'} session scheduled for ${new Date(session.scheduled_start).toLocaleTimeString()} was not started. Therapist was assigned but session was not begun.`,
      ]
    );

    // Create task for nurse supervisor to follow up
    await client.query(
      `INSERT INTO tasks (
        tenant_id, patient_id, admission_id, alert_id,
        task_type, status, priority, title, description,
        assigned_to_role
      ) SELECT
        current_tenant_id(), $1, $2,
        (SELECT alert_id FROM alerts WHERE patient_id = $1 AND alert_type = 'session_missed' ORDER BY created_at DESC LIMIT 1),
        'document_missed_care', 'pending', 'high',
        $3, $4, 'Nurse Supervisor'`,
      [
        session.patient_id,
        session.admission_id,
        `Follow up on missed therapy session`,
        `${session.program_name || 'Therapy'} session for ${session.first_name} ${session.last_name} was missed. Please document reason and coordinate rescheduling.`,
      ]
    );

    // Audit log
    await client.query(
      `INSERT INTO audit_logs (tenant_id, action, resource_type, resource_id, patient_id, details)
       SELECT current_tenant_id(), 'SESSION_MISSED', 'session', $1, $2, $3`,
      [
        session.session_id,
        session.patient_id,
        JSON.stringify({
          autoDetected: true,
          scheduledStart: session.scheduled_start,
          scheduledEnd: session.scheduled_end,
          therapist: session.assigned_physiotherapist,
          programId: session.program_id,
        }),
      ]
    );

    console.log(
      `[WORKER] Missed session detected: ${session.session_id} ` +
      `for ${session.first_name} ${session.last_name} ` +
      `(tenant: ${tenant.subdomain})`
    );
  }

  if (missedSessions.length > 0) {
    console.log(
      `[WORKER] ${missedSessions.length} missed session(s) flagged for tenant ${tenant.subdomain}`
    );
  }
}
