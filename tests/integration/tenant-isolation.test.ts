/**
 * Tenant Isolation Integration Tests
 *
 * Proves that cross-tenant data access is impossible at the DB level.
 * Tests RLS enforcement with actual PostgreSQL queries.
 */
import {
  getPool, closePool, seedTestData, cleanTestData, queryAsTenant,
  TEST_TENANT_ID, TEST_TENANT_B_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_ROOM_ID,
} from './setup';

beforeAll(async () => { await seedTestData(); });
afterAll(async () => { await cleanTestData(); await closePool(); });

describe('Tenant Isolation — RLS Enforcement', () => {
  // ============================================================
  // PATIENTS
  // ============================================================

  test('Tenant A can see its own patients', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID, 'SELECT * FROM patients');
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((r) => expect(r.tenant_id).toBe(TEST_TENANT_ID));
  });

  test('Tenant B sees ZERO patients from Tenant A', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM patients');
    expect(rows.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A patient by ID', async () => {
    const rows = await queryAsTenant(
      TEST_TENANT_B_ID,
      'SELECT * FROM patients WHERE patient_id = $1',
      [TEST_PATIENT_ID]
    );
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // ADMISSIONS
  // ============================================================

  test('Tenant A can see its admissions', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID, 'SELECT * FROM admissions');
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((r) => expect(r.tenant_id).toBe(TEST_TENANT_ID));
  });

  test('Tenant B sees ZERO admissions', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM admissions');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // ROOMS
  // ============================================================

  test('Tenant A sees its rooms', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID, 'SELECT * FROM rooms');
    expect(rows.length).toBeGreaterThan(0);
  });

  test('Tenant B sees ZERO rooms', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM rooms');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // USERS
  // ============================================================

  test('Tenant A sees its users', async () => {
    const rows = await queryAsTenant(TEST_TENANT_ID, 'SELECT * FROM users');
    expect(rows.length).toBe(6); // All 6 test roles
  });

  test('Tenant B sees ZERO users from Tenant A', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM users');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // CLINICAL LOGS
  // ============================================================

  test('Tenant B cannot access Tenant A catheter logs', async () => {
    // First insert a log as Tenant A
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO catheterization_logs (tenant_id, patient_id, admission_id, logged_by, volume_ml, catheter_type, occurred_at)
       VALUES ($1, $2, $3, $4, 350, 'intermittent', NOW())`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, 'bbbbbbbb-0004-test-test-bbbbbbbbbbbb']
    );

    const tenantALogs = await queryAsTenant(TEST_TENANT_ID, 'SELECT * FROM catheterization_logs');
    expect(tenantALogs.length).toBeGreaterThan(0);

    const tenantBLogs = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM catheterization_logs');
    expect(tenantBLogs.length).toBe(0);
  });

  test('Tenant B cannot access Tenant A vital signs', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM vital_signs_logs');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // THERAPY PROGRAMS
  // ============================================================

  test('Tenant B cannot see Tenant A therapy programs', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM physiotherapy_programs');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // ALERTS
  // ============================================================

  test('Tenant B cannot see Tenant A alerts', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM alerts');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // CARE CONFIGURATIONS
  // ============================================================

  test('Tenant B cannot see Tenant A care configurations', async () => {
    const rows = await queryAsTenant(TEST_TENANT_B_ID, 'SELECT * FROM care_configurations');
    expect(rows.length).toBe(0);
  });

  // ============================================================
  // CROSS-WRITE PREVENTION
  // ============================================================

  test('Tenant B cannot insert a patient into Tenant A scope', async () => {
    // When SET LOCAL is Tenant B, inserting with Tenant A's ID should fail RLS
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TEST_TENANT_B_ID]);

      // Try to write with Tenant A's tenant_id — RLS should block
      const result = await client.query(
        `INSERT INTO patients (tenant_id, first_name, last_name, date_of_birth, gender, created_by)
         VALUES ($1, 'Evil', 'Hacker', '2000-01-01', 'M', $2)
         RETURNING patient_id`,
        [TEST_TENANT_ID, 'bbbbbbbb-0004-test-test-bbbbbbbbbbbb']
      );

      // If RLS is working, this insert should either fail or the row won't be visible
      // PostgreSQL RLS WITH CHECK prevents the insert
      await client.query('COMMIT');

      // Verify the row is NOT accessible from either tenant
      const fromA = await queryAsTenant(TEST_TENANT_ID,
        "SELECT * FROM patients WHERE first_name = 'Evil'");
      const fromB = await queryAsTenant(TEST_TENANT_B_ID,
        "SELECT * FROM patients WHERE first_name = 'Evil'");

      // Either the insert was blocked by RLS, or it went to Tenant B's scope
      expect(fromA.length).toBe(0);
    } catch (err: any) {
      await client.query('ROLLBACK');
      // RLS violation error is the EXPECTED outcome
      expect(err.message).toMatch(/row-level security|policy/i);
    } finally {
      client.release();
    }
  });
});

describe('Tenant Isolation — Audit Immutability', () => {
  test('Audit logs cannot be updated', async () => {
    // Insert an audit entry
    await queryAsTenant(TEST_TENANT_ID,
      `INSERT INTO audit_logs (tenant_id, action, details)
       VALUES ($1, 'INTEGRATION_TEST', '{"test": true}')`,
      [TEST_TENANT_ID]
    );

    // Attempt to update — should be blocked by trigger
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TEST_TENANT_ID]);
      await client.query(
        `UPDATE audit_logs SET action = 'TAMPERED' WHERE action = 'INTEGRATION_TEST'`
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

  test('Audit logs cannot be deleted', async () => {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TEST_TENANT_ID]);
      await client.query(
        `DELETE FROM audit_logs WHERE action = 'INTEGRATION_TEST'`
      );
      await client.query('COMMIT');
      fail('DELETE should have been blocked');
    } catch (err: any) {
      await client.query('ROLLBACK');
      expect(err.message).toMatch(/immutable|forbidden/i);
    } finally {
      client.release();
    }
  });
});
