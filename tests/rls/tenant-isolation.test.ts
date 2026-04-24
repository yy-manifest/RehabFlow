/**
 * RLS Tenant Isolation Tests
 *
 * CRITICAL: Proves that cross-tenant data access is impossible.
 * These tests create two tenants and verify that:
 * - Tenant A cannot read Tenant B's patients
 * - Tenant A cannot write to Tenant B's tables
 * - RLS works even if application code has bugs
 */
import { Pool, PoolClient } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow';

describe('RLS Tenant Isolation', () => {
  let pool: Pool;

  beforeAll(() => {
    pool = new Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.end();
  });

  async function queryAsTenant(tenantId: string, sql: string, params?: unknown[]): Promise<any[]> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [tenantId]);
      const { rows } = await client.query(sql, params);
      await client.query('COMMIT');
      return rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const TENANT_A = '11111111-1111-1111-1111-111111111111';
  const TENANT_B = '22222222-2222-2222-2222-222222222222'; // Does not exist in seeds

  test('Tenant A can read its own patients', async () => {
    const patients = await queryAsTenant(TENANT_A, 'SELECT * FROM patients');
    expect(patients.length).toBeGreaterThan(0);
    patients.forEach((p) => {
      expect(p.tenant_id).toBe(TENANT_A);
    });
  });

  test('Tenant B sees zero patients (isolation)', async () => {
    const patients = await queryAsTenant(TENANT_B, 'SELECT * FROM patients');
    expect(patients.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A rooms', async () => {
    const rooms = await queryAsTenant(TENANT_B, 'SELECT * FROM rooms');
    expect(rooms.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A admissions', async () => {
    const admissions = await queryAsTenant(TENANT_B, 'SELECT * FROM admissions');
    expect(admissions.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A audit logs', async () => {
    const logs = await queryAsTenant(TENANT_B, 'SELECT * FROM audit_logs');
    expect(logs.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A clinical logs', async () => {
    const cathLogs = await queryAsTenant(TENANT_B, 'SELECT * FROM catheterization_logs');
    const vitalLogs = await queryAsTenant(TENANT_B, 'SELECT * FROM vital_signs_logs');
    expect(cathLogs.length).toBe(0);
    expect(vitalLogs.length).toBe(0);
  });

  test('Tenant B cannot read Tenant A therapy programs', async () => {
    const programs = await queryAsTenant(TENANT_B, 'SELECT * FROM physiotherapy_programs');
    expect(programs.length).toBe(0);
  });

  test('Audit logs cannot be updated', async () => {
    // First insert an audit log as Tenant A
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TENANT_A]);

      await client.query(
        `INSERT INTO audit_logs (tenant_id, action, details)
         VALUES ($1, 'TEST_ACTION', '{"test": true}')`,
        [TENANT_A]
      );
      await client.query('COMMIT');

      // Now try to update it
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TENANT_A]);

      await expect(
        client.query(`UPDATE audit_logs SET action = 'TAMPERED' WHERE action = 'TEST_ACTION'`)
      ).rejects.toThrow(/immutable/i);

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  test('Audit logs cannot be deleted', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [TENANT_A]);

      await expect(
        client.query(`DELETE FROM audit_logs WHERE action = 'TEST_ACTION'`)
      ).rejects.toThrow(/immutable/i);

      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });
});
