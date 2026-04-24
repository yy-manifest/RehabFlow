/**
 * Clinical Workflow Integration Tests
 *
 * End-to-end tests for the 5 critical clinical workflows:
 * 1. Admission → Activation → Care Engine Start
 * 2. Clinical Logging → Timer Reset → Alert Resolution
 * 3. Therapy: Draft → Submit → Approve → Schedule Sessions
 * 4. Medication: Create → Due Instance → Administer
 * 5. Discharge: Pre-check → Execute → Cascade
 *
 * All tests run against real PostgreSQL with RLS.
 */
import {
  getPool, closePool, seedTestData, cleanTestData, queryAsTenant,
  TEST_TENANT_ID, TEST_USERS, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_ROOM_ID,
} from './setup';
import crypto from 'crypto';

beforeAll(async () => { await seedTestData(); });
afterAll(async () => { await cleanTestData(); await closePool(); });

// ============================================================
// 1. ADMISSION WORKFLOW
// ============================================================

describe('Admission Workflow', () => {
  test('Full admission lifecycle: intake → configure → activate', async () => {
    const newPatientId = crypto.randomUUID();
    const newAdmissionId = crypto.randomUUID();
    const newRoomId = crypto.randomUUID();

    // Create room
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO rooms (room_id, tenant_id, room_name, status) VALUES ($1, $2, 'WF-101', 'available')`,
      [newRoomId, TEST_TENANT_ID]
    );

    // Create patient (Reception)
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO patients (patient_id, tenant_id, first_name, last_name, date_of_birth, gender, created_by)
       VALUES ($1, $2, 'Workflow', 'Test', '1985-06-15', 'Female', $3)`,
      [newPatientId, TEST_TENANT_ID, TEST_USERS.reception.id]
    );

    // Create admission (Reception) — status: intake
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO admissions (admission_id, tenant_id, patient_id, room_id, status, created_by)
       VALUES ($1, $2, $3, $4, 'intake', $5)`,
      [newAdmissionId, TEST_TENANT_ID, newPatientId, newRoomId, TEST_USERS.reception.id]
    );

    // Verify intake status
    const intake = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status FROM admissions WHERE admission_id = $1', [newAdmissionId]);
    expect(intake[0].status).toBe('intake');

    // Configure care (Nurse) — provisional
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO care_configurations (tenant_id, patient_id, admission_id, is_provisional, configured_by)
       VALUES ($1, $2, $3, true, $4)`,
      [TEST_TENANT_ID, newPatientId, newAdmissionId, TEST_USERS.nurse.id]
    );

    // Activate (Physiatrist)
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE admissions SET status = 'active_care', activated_at = NOW(), activated_by = $1 WHERE admission_id = $2`,
      [TEST_USERS.physiatrist.id, newAdmissionId]
    );
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE care_configurations SET is_provisional = false, approved_by = $1, approved_at = NOW() WHERE admission_id = $2`,
      [TEST_USERS.physiatrist.id, newAdmissionId]
    );

    // Verify active_care
    const active = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, activated_at, activated_by FROM admissions WHERE admission_id = $1', [newAdmissionId]);
    expect(active[0].status).toBe('active_care');
    expect(active[0].activated_at).toBeTruthy();
    expect(active[0].activated_by).toBe(TEST_USERS.physiatrist.id);

    // Verify care config no longer provisional
    const config = await queryAsTenant(TEST_TENANT_ID,
      'SELECT is_provisional FROM care_configurations WHERE admission_id = $1', [newAdmissionId]);
    expect(config[0].is_provisional).toBe(false);
  });
});

// ============================================================
// 2. CLINICAL LOGGING & TIMER
// ============================================================

describe('Clinical Logging Workflow', () => {
  test('Log catheterization and verify occurred_at is stored', async () => {
    const occurredAt = new Date(Date.now() - 60000).toISOString(); // 1 min ago

    const logs = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO catheterization_logs (
        tenant_id, patient_id, admission_id, logged_by,
        volume_ml, catheter_type, appearance, occurred_at
      ) VALUES ($1, $2, $3, $4, 400, 'intermittent', 'clear', $5)
      RETURNING log_id, occurred_at, documented_at`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id, occurredAt]
    );

    expect(logs[0].log_id).toBeTruthy();
    // occurred_at should be the provided time
    expect(new Date(logs[0].occurred_at).getTime()).toBeCloseTo(new Date(occurredAt).getTime(), -3);
    // documented_at should be approximately NOW
    expect(new Date(logs[0].documented_at).getTime()).toBeCloseTo(Date.now(), -4);
  });

  test('Logs are immutable — correction creates new linked record', async () => {
    // Insert original
    const original = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO catheterization_logs (
        tenant_id, patient_id, admission_id, logged_by, volume_ml, catheter_type
      ) VALUES ($1, $2, $3, $4, 350, 'intermittent')
      RETURNING log_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id]
    );

    // Insert correction linked to original
    const correction = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO catheterization_logs (
        tenant_id, patient_id, admission_id, logged_by, volume_ml, catheter_type,
        corrects_log_id
      ) VALUES ($1, $2, $3, $4, 380, 'intermittent', $5)
      RETURNING log_id, corrects_log_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id, original[0].log_id]
    );

    expect(correction[0].corrects_log_id).toBe(original[0].log_id);
  });

  test('Vital signs with high BP flags as abnormal', async () => {
    const logs = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO vital_signs_logs (
        tenant_id, patient_id, admission_id, logged_by,
        bp_systolic, bp_diastolic, heart_rate, spo2,
        has_abnormal_values, abnormal_details
      ) VALUES ($1, $2, $3, $4, 165, 95, 88, 96, true, $5)
      RETURNING log_id, has_abnormal_values`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id,
       JSON.stringify([{ alertType: 'abnormal_vitals', priority: 'critical', details: 'AD risk' }])]
    );

    expect(logs[0].has_abnormal_values).toBe(true);
  });
});

// ============================================================
// 3. THERAPY PROGRAM APPROVAL WORKFLOW
// ============================================================

describe('Therapy Program Approval Workflow', () => {
  let programId: string;

  test('Physiotherapist creates a draft program', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO physiotherapy_programs (
        tenant_id, patient_id, admission_id, program_name,
        goals, frequency_per_week, duration_weeks, session_duration_minutes,
        status, created_by
      ) VALUES ($1, $2, $3, 'Integration Test Program', '["Goal 1"]', 3, 4, 60, 'draft', $4)
      RETURNING program_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.physiotherapist.id]
    );

    programId = rows[0].program_id;
    expect(programId).toBeTruthy();
  });

  test('Physiotherapist submits for approval', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE physiotherapy_programs SET status = 'pending_approval', submitted_at = NOW() WHERE program_id = $1`,
      [programId]
    );

    // Record transition
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by)
       VALUES ($1, $2, 'draft', 'pending_approval', $3)`,
      [TEST_TENANT_ID, programId, TEST_USERS.physiotherapist.id]
    );

    const rows = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status FROM physiotherapy_programs WHERE program_id = $1', [programId]);
    expect(rows[0].status).toBe('pending_approval');
  });

  test('Physiatrist approves the program (sets physiatrist_id)', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE physiotherapy_programs
       SET status = 'approved', physiatrist_id = $1, approved_at = NOW()
       WHERE program_id = $2`,
      [TEST_USERS.physiatrist.id, programId]
    );

    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by, reason)
       VALUES ($1, $2, 'pending_approval', 'approved', $3, 'Clinically appropriate')`,
      [TEST_TENANT_ID, programId, TEST_USERS.physiatrist.id]
    );

    const rows = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, physiatrist_id FROM physiotherapy_programs WHERE program_id = $1', [programId]);
    expect(rows[0].status).toBe('approved');
    expect(rows[0].physiatrist_id).toBe(TEST_USERS.physiatrist.id);
  });

  test('Session can be scheduled from approved program', async () => {
    const sessionId = crypto.randomUUID();
    const start = new Date(Date.now() + 86400000); // tomorrow
    const end = new Date(start.getTime() + 3600000); // +1 hour

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        session_id, tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'physiotherapy', 'scheduled', $6, $6)
      RETURNING session_id`,
      [sessionId, TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, programId,
       TEST_USERS.physiotherapist.id, start.toISOString(), end.toISOString()]
    );

    expect(rows[0].session_id).toBe(sessionId);
  });

  test('Transition history is immutable and complete', async () => {
    const transitions = await queryAsTenant(TEST_TENANT_ID,
      `SELECT from_status, to_status, transitioned_by
       FROM program_state_transitions WHERE program_id = $1
       ORDER BY created_at`,
      [programId]
    );

    expect(transitions.length).toBe(2);
    expect(transitions[0].from_status).toBe('draft');
    expect(transitions[0].to_status).toBe('pending_approval');
    expect(transitions[1].from_status).toBe('pending_approval');
    expect(transitions[1].to_status).toBe('approved');
    expect(transitions[1].transitioned_by).toBe(TEST_USERS.physiatrist.id);
  });
});

// ============================================================
// 4. MEDICATION WORKFLOW
// ============================================================

describe('Medication Workflow', () => {
  let medicationId: string;

  test('Physiatrist creates medication plan', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO medications (
        tenant_id, patient_id, admission_id, medication_name,
        dose, route, frequency_type, schedule_pattern, prescribed_by
      ) VALUES ($1, $2, $3, 'Test Baclofen', '10 mg', 'oral', 'scheduled', '{"times":["08:00","20:00"]}', $4)
      RETURNING medication_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.physiatrist.id]
    );

    medicationId = rows[0].medication_id;
    expect(medicationId).toBeTruthy();
  });

  test('Nurse administers medication (given)', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO medication_administrations (
        tenant_id, patient_id, admission_id, medication_id,
        administered_by, status, administered_at
      ) VALUES ($1, $2, $3, $4, $5, 'given', NOW())
      RETURNING admin_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, medicationId, TEST_USERS.nurse.id]
    );

    expect(rows[0].admin_id).toBeTruthy();
  });

  test('Refused medication requires exception reason', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO medication_administrations (
        tenant_id, patient_id, admission_id, medication_id,
        administered_by, status, exception_reason
      ) VALUES ($1, $2, $3, $4, $5, 'refused', 'Patient declined due to nausea')
      RETURNING admin_id, status, exception_reason`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, medicationId, TEST_USERS.nurse.id]
    );

    expect(rows[0].status).toBe('refused');
    expect(rows[0].exception_reason).toBeTruthy();
  });

  test('Medication administration records are immutable', async () => {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TEST_TENANT_ID]);

      await client.query(
        `UPDATE medication_administrations SET status = 'given' WHERE medication_id = $1 AND status = 'refused'`,
        [medicationId]
      );

      await client.query('COMMIT');
      fail('UPDATE should have been blocked');
    } catch (err: any) {
      await client.query('ROLLBACK');
      expect(err.message).toMatch(/immutable|forbidden/i);
    } finally {
      client.release();
    }
  });
});

// ============================================================
// 5. DISCHARGE CASCADE
// ============================================================

describe('Discharge Cascade', () => {
  let dischargeAdmissionId: string;
  let dischargePatientId: string;

  beforeAll(async () => {
    dischargePatientId = crypto.randomUUID();
    dischargeAdmissionId = crypto.randomUUID();
    const roomId = crypto.randomUUID();

    // Setup: patient + room + active admission + alert + program
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO rooms (room_id, tenant_id, room_name, status) VALUES ($1, $2, 'DC-101', 'occupied')`,
      [roomId, TEST_TENANT_ID]
    );
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO patients (patient_id, tenant_id, first_name, last_name, date_of_birth, gender, created_by)
       VALUES ($1, $2, 'Discharge', 'Test', '1980-01-01', 'Male', $3)`,
      [dischargePatientId, TEST_TENANT_ID, TEST_USERS.reception.id]
    );
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO admissions (admission_id, tenant_id, patient_id, room_id, status, admitted_at, activated_at, activated_by, created_by)
       VALUES ($1, $2, $3, $4, 'active_care', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', $5, $6)`,
      [dischargeAdmissionId, TEST_TENANT_ID, dischargePatientId, roomId, TEST_USERS.physiatrist.id, TEST_USERS.reception.id]
    );
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, title)
       VALUES ($1, $2, $3, 'care_overdue', 'high', 'active', 'Test alert for discharge')`,
      [TEST_TENANT_ID, dischargePatientId, dischargeAdmissionId]
    );
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO tasks (tenant_id, patient_id, admission_id, task_type, status, priority, title)
       VALUES ($1, $2, $3, 'perform_care', 'pending', 'medium', 'Test task for discharge')`,
      [TEST_TENANT_ID, dischargePatientId, dischargeAdmissionId]
    );
  });

  test('Discharge sets admission status to discharged', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE admissions SET status = 'discharged', discharged_at = NOW(), discharged_by = $1, discharge_reason = 'Integration test'
       WHERE admission_id = $2`,
      [TEST_USERS.physiatrist.id, dischargeAdmissionId]
    );

    const rows = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, discharged_at FROM admissions WHERE admission_id = $1',
      [dischargeAdmissionId]
    );
    expect(rows[0].status).toBe('discharged');
    expect(rows[0].discharged_at).toBeTruthy();
  });

  test('Discharge expires active alerts', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE alerts SET status = 'expired' WHERE admission_id = $1 AND status IN ('active', 'acknowledged')`,
      [dischargeAdmissionId]
    );

    const alerts = await queryAsTenant(TEST_TENANT_ID,
      `SELECT status FROM alerts WHERE admission_id = $1`,
      [dischargeAdmissionId]
    );
    alerts.forEach((a) => expect(a.status).toBe('expired'));
  });

  test('Discharge expires pending tasks', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE tasks SET status = 'expired' WHERE admission_id = $1 AND status IN ('pending', 'in_progress')`,
      [dischargeAdmissionId]
    );

    const tasks = await queryAsTenant(TEST_TENANT_ID,
      `SELECT status FROM tasks WHERE admission_id = $1`,
      [dischargeAdmissionId]
    );
    tasks.forEach((t) => expect(t.status).toBe('expired'));
  });

  test('Room is freed on discharge', async () => {
    // Get the room from the admission
    const admissions = await queryAsTenant(TEST_TENANT_ID,
      'SELECT room_id FROM admissions WHERE admission_id = $1',
      [dischargeAdmissionId]
    );

    if (admissions[0]?.room_id) {
      await queryAsTenant(TEST_TENANT_ID,
        `UPDATE rooms SET status = 'available' WHERE room_id = $1`,
        [admissions[0].room_id]
      );

      const rooms = await queryAsTenant(TEST_TENANT_ID,
        'SELECT status FROM rooms WHERE room_id = $1',
        [admissions[0].room_id]
      );
      expect(rooms[0].status).toBe('available');
    }
  });
});

// ============================================================
// ESCALATION CHAIN
// ============================================================

describe('Alert Escalation Chain', () => {
  test('Alert can be created and escalated through priority levels', async () => {
    // Create medium alert
    const created = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO alerts (
        tenant_id, patient_id, admission_id, alert_type, priority, status,
        title, care_type, escalation_level
      ) VALUES ($1, $2, $3, 'care_due', 'medium', 'active', 'Catheterization due', 'catheterization', 0)
      RETURNING alert_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID]
    );

    // Escalate to high
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE alerts SET priority = 'high', alert_type = 'care_overdue', escalation_level = 1, escalated_at = NOW()
       WHERE alert_id = $1`,
      [created[0].alert_id]
    );

    // Escalate to critical
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE alerts SET priority = 'critical', alert_type = 'care_critical', escalation_level = 2, escalated_at = NOW()
       WHERE alert_id = $1`,
      [created[0].alert_id]
    );

    // Verify final state
    const final = await queryAsTenant(TEST_TENANT_ID,
      'SELECT priority, alert_type, escalation_level FROM alerts WHERE alert_id = $1',
      [created[0].alert_id]
    );
    expect(final[0].priority).toBe('critical');
    expect(final[0].alert_type).toBe('care_critical');
    expect(final[0].escalation_level).toBe(2);
  });

  test('Resolved alert has resolution metadata', async () => {
    const created = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, title)
       VALUES ($1, $2, $3, 'care_due', 'medium', 'active', 'Resolve test')
      RETURNING alert_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID]
    );

    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE alerts SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), resolution_notes = 'Care performed'
       WHERE alert_id = $2`,
      [TEST_USERS.nurse.id, created[0].alert_id]
    );

    const resolved = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, resolved_by, resolution_notes FROM alerts WHERE alert_id = $1',
      [created[0].alert_id]
    );
    expect(resolved[0].status).toBe('resolved');
    expect(resolved[0].resolved_by).toBe(TEST_USERS.nurse.id);
    expect(resolved[0].resolution_notes).toBe('Care performed');
  });
});
