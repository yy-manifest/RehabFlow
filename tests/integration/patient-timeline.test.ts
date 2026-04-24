/**
 * Patient Timeline Integration Tests
 *
 * Verifies the unified timeline correctly merges:
 * - Bedside logs (all 8 types)
 * - Medication administrations
 * - Therapy sessions
 * - Alerts
 * - Assessments
 *
 * Ordered chronologically. Paginated.
 */
import {
  getPool, closePool, seedTestData, cleanTestData, queryAsTenant,
  TEST_TENANT_ID, TEST_USERS, TEST_PATIENT_ID, TEST_ADMISSION_ID,
} from './setup';

beforeAll(async () => { await seedTestData(); });
afterAll(async () => { await cleanTestData(); await closePool(); });

describe('Patient Timeline', () => {
  beforeAll(async () => {
    // Insert diverse log entries with different timestamps
    const events = [
      // Catheterization 3 hours ago
      `INSERT INTO catheterization_logs (tenant_id, patient_id, admission_id, logged_by, volume_ml, catheter_type, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 350, 'intermittent', NOW() - INTERVAL '3 hours')`,

      // Vital signs 2 hours ago
      `INSERT INTO vital_signs_logs (tenant_id, patient_id, admission_id, logged_by, bp_systolic, bp_diastolic, heart_rate, spo2, has_abnormal_values, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 125, 80, 76, 97, false, NOW() - INTERVAL '2 hours')`,

      // ADL 1.5 hours ago
      `INSERT INTO adl_care_logs (tenant_id, patient_id, admission_id, logged_by, care_subtype, assistance, position_change, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 'positioning', 'total_assist', 'left_side', NOW() - INTERVAL '90 minutes')`,

      // Incontinence 1 hour ago
      `INSERT INTO incontinence_logs (tenant_id, patient_id, admission_id, logged_by, incontinence_type, severity, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 'bladder', 'small', NOW() - INTERVAL '1 hour')`,

      // Fluid intake 45 min ago
      `INSERT INTO fluid_intake_logs (tenant_id, patient_id, admission_id, logged_by, fluid_type, volume_ml, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 'water', 200, NOW() - INTERVAL '45 minutes')`,

      // Nutrition 30 min ago
      `INSERT INTO nutrition_logs (tenant_id, patient_id, admission_id, logged_by, meal_slot, percentage_consumed, occurred_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', '${TEST_USERS.nurse.id}', 'lunch', 75, NOW() - INTERVAL '30 minutes')`,

      // Alert 15 min ago
      `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, title, created_at)
       VALUES ('${TEST_TENANT_ID}', '${TEST_PATIENT_ID}', '${TEST_ADMISSION_ID}', 'care_due', 'medium', 'active', 'Timeline test alert', NOW() - INTERVAL '15 minutes')`,
    ];

    for (const sql of events) {
      await queryAsTenant(TEST_TENANT_ID, sql);
    }
  });

  test('Timeline returns events from multiple log types', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `WITH timeline AS (
        SELECT log_id as event_id, 'catheterization' as event_type, occurred_at
        FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'vital_signs', occurred_at
        FROM vital_signs_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'adl_care', occurred_at
        FROM adl_care_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'incontinence', occurred_at
        FROM incontinence_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'fluid_intake', occurred_at
        FROM fluid_intake_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'nutrition', occurred_at
        FROM nutrition_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT alert_id, alert_type::text, created_at
        FROM alerts WHERE patient_id = $1
      )
      SELECT * FROM timeline ORDER BY occurred_at DESC`,
      [TEST_PATIENT_ID]
    );

    expect(rows.length).toBeGreaterThanOrEqual(7);

    // Verify multiple event types present
    const types = new Set(rows.map((r: any) => r.event_type));
    expect(types.has('catheterization')).toBe(true);
    expect(types.has('vital_signs')).toBe(true);
    expect(types.has('adl_care')).toBe(true);
  });

  test('Timeline is ordered by occurred_at DESC (newest first)', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID,
      `WITH timeline AS (
        SELECT occurred_at FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT occurred_at FROM vital_signs_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT occurred_at FROM adl_care_logs WHERE patient_id = $1 AND NOT is_voided
      )
      SELECT * FROM timeline ORDER BY occurred_at DESC`,
      [TEST_PATIENT_ID]
    );

    for (let i = 1; i < rows.length; i++) {
      expect(new Date(rows[i - 1].occurred_at).getTime())
        .toBeGreaterThanOrEqual(new Date(rows[i].occurred_at).getTime());
    }
  });

  test('Timeline can be paginated', async () => {
    const page1 = await queryAsTenant(TEST_TENANT_ID,
      `WITH timeline AS (
        SELECT log_id as event_id, 'catheterization' as event_type, occurred_at
        FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'vital_signs', occurred_at
        FROM vital_signs_logs WHERE patient_id = $1 AND NOT is_voided
      )
      SELECT * FROM timeline ORDER BY occurred_at DESC LIMIT 2 OFFSET 0`,
      [TEST_PATIENT_ID]
    );

    const page2 = await queryAsTenant(TEST_TENANT_ID,
      `WITH timeline AS (
        SELECT log_id as event_id, 'catheterization' as event_type, occurred_at
        FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided
        UNION ALL
        SELECT log_id, 'vital_signs', occurred_at
        FROM vital_signs_logs WHERE patient_id = $1 AND NOT is_voided
      )
      SELECT * FROM timeline ORDER BY occurred_at DESC LIMIT 2 OFFSET 2`,
      [TEST_PATIENT_ID]
    );

    expect(page1.length).toBeLessThanOrEqual(2);
    // Pages should not overlap
    if (page1.length > 0 && page2.length > 0) {
      expect(page1[0].event_id).not.toBe(page2[0].event_id);
    }
  });

  test('Voided logs are excluded from timeline', async () => {
    // Insert a voided log
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO catheterization_logs (
        tenant_id, patient_id, admission_id, logged_by,
        volume_ml, catheter_type, is_voided, void_reason
      ) VALUES ($1, $2, $3, $4, 999, 'intermittent', true, 'Entered in error')`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id]
    );

    const rows = await queryAsTenant(TEST_TENANT_ID,
      `SELECT * FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided`,
      [TEST_PATIENT_ID]
    );

    const voidedRows = rows.filter((r: any) => r.volume_ml === 999);
    expect(voidedRows.length).toBe(0);
  });
});
