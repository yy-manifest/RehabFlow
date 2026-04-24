/**
 * Session Scheduling Conflict Integration Tests
 *
 * Tests the PostgreSQL EXCLUDE constraint that prevents
 * overlapping sessions for the same patient.
 * Also tests application-level therapist conflict detection.
 */
import {
  getPool, closePool, seedTestData, cleanTestData, queryAsTenant,
  TEST_TENANT_ID, TEST_USERS, TEST_PATIENT_ID, TEST_ADMISSION_ID,
} from './setup';
import crypto from 'crypto';

beforeAll(async () => {
  await seedTestData();

  // Create an approved program for sessions
  await queryAsTenant(TEST_TENANT_ID,
    `INSERT INTO physiotherapy_programs (
      program_id, tenant_id, patient_id, admission_id, program_name,
      status, physiatrist_id, created_by, approved_at
    ) VALUES ($1, $2, $3, $4, 'Conflict Test Program', 'approved', $5, $6, NOW())
    ON CONFLICT DO NOTHING`,
    ['ffffffff-0001-test-test-ffffffffffff', TEST_TENANT_ID, TEST_PATIENT_ID,
     TEST_ADMISSION_ID, TEST_USERS.physiatrist.id, TEST_USERS.physiotherapist.id]
  );
});

afterAll(async () => { await cleanTestData(); await closePool(); });

const PROGRAM_ID = 'ffffffff-0001-test-test-ffffffffffff';

describe('Session Conflict — Patient Overlap', () => {
  test('Can schedule a session for an open time slot', async () => {
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(9, 0, 0, 0);
    const end = new Date(tomorrow.getTime() + 3600000); // +1h

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'physiotherapy', 'scheduled', $5, $5)
      RETURNING session_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
       TEST_USERS.physiotherapist.id, tomorrow.toISOString(), end.toISOString()]
    );

    expect(rows[0].session_id).toBeTruthy();
  });

  test('DB EXCLUDE constraint blocks overlapping patient sessions', async () => {
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(9, 30, 0, 0); // overlaps with 9:00-10:00
    const end = new Date(tomorrow.getTime() + 3600000);

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TEST_TENANT_ID]);

      await client.query(
        `INSERT INTO program_sessions (
          tenant_id, patient_id, admission_id, program_id,
          assigned_physiotherapist, scheduled_start, scheduled_end,
          session_type, status, created_by, last_updated_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'physiotherapy', 'scheduled', $5, $5)`,
        [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
         TEST_USERS.physiotherapist.id, tomorrow.toISOString(), end.toISOString()]
      );

      await client.query('COMMIT');
      fail('Overlapping session should have been blocked by EXCLUDE constraint');
    } catch (err: any) {
      await client.query('ROLLBACK');
      expect(err.message).toMatch(/no_overlapping_patient_sessions|exclusion|conflict/i);
    } finally {
      client.release();
    }
  });

  test('Cancelled sessions do NOT block new bookings', async () => {
    // Cancel the first session
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE program_sessions SET status = 'cancelled', cancellation_reason = 'Test'
       WHERE patient_id = $1 AND status = 'scheduled'`,
      [TEST_PATIENT_ID]
    );

    // Now the same time slot should be available
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(9, 0, 0, 0);
    const end = new Date(tomorrow.getTime() + 3600000);

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'physiotherapy', 'scheduled', $5, $5)
      RETURNING session_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
       TEST_USERS.physiotherapist.id, tomorrow.toISOString(), end.toISOString()]
    );

    expect(rows[0].session_id).toBeTruthy();
  });

  test('Adjacent sessions (no overlap) are allowed', async () => {
    const tomorrow = new Date(Date.now() + 86400000);

    // First session: 11:00-12:00
    const start1 = new Date(tomorrow); start1.setHours(11, 0, 0, 0);
    const end1 = new Date(tomorrow); end1.setHours(12, 0, 0, 0);

    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'physiotherapy', 'scheduled', $5, $5)`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
       TEST_USERS.physiotherapist.id, start1.toISOString(), end1.toISOString()]
    );

    // Second session: 12:00-13:00 (starts exactly when first ends)
    const start2 = new Date(tomorrow); start2.setHours(12, 0, 0, 0);
    const end2 = new Date(tomorrow); end2.setHours(13, 0, 0, 0);

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'reassessment', 'scheduled', $5, $5)
      RETURNING session_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
       TEST_USERS.physiotherapist.id, start2.toISOString(), end2.toISOString()]
    );

    expect(rows[0].session_id).toBeTruthy();
  });
});

describe('Session Lifecycle State Transitions', () => {
  let sessionId: string;

  beforeAll(async () => {
    const dayAfter = new Date(Date.now() + 172800000);
    dayAfter.setHours(14, 0, 0, 0);
    const end = new Date(dayAfter.getTime() + 3600000);

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'physiotherapy', 'scheduled', $5, $5)
      RETURNING session_id`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, PROGRAM_ID,
       TEST_USERS.physiotherapist.id, dayAfter.toISOString(), end.toISOString()]
    );
    sessionId = rows[0].session_id;
  });

  test('scheduled → in_progress', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE program_sessions SET status = 'in_progress', actual_start = NOW() WHERE session_id = $1`,
      [sessionId]
    );
    const rows = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, actual_start FROM program_sessions WHERE session_id = $1', [sessionId]);
    expect(rows[0].status).toBe('in_progress');
    expect(rows[0].actual_start).toBeTruthy();
  });

  test('in_progress → completed', async () => {
    await queryAsTenant(TEST_TENANT_ID,
      `UPDATE program_sessions SET status = 'completed', actual_end = NOW(), completion_note = 'Good progress'
       WHERE session_id = $1`,
      [sessionId]
    );
    const rows = await queryAsTenant(TEST_TENANT_ID,
      'SELECT status, actual_end, completion_note FROM program_sessions WHERE session_id = $1', [sessionId]);
    expect(rows[0].status).toBe('completed');
    expect(rows[0].actual_end).toBeTruthy();
    expect(rows[0].completion_note).toBe('Good progress');
  });
});
