/**
 * Integration Test Setup
 *
 * Provides test utilities for API integration tests:
 * - Real PostgreSQL database (test schema)
 * - Express app instance with full middleware chain
 * - Test tenant, users (all 6 roles), patients, admissions
 * - JWT token generation per role
 * - Supertest request helpers with tenant subdomain
 *
 * IMPORTANT: Uses a separate test database or transaction rollback.
 */
import { Pool, PoolClient } from 'pg';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const DATABASE_URL = process.env.TEST_DATABASE_URL
  || process.env.DATABASE_URL
  || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow';

const JWT_SECRET = process.env.AUTH_SECRET || 'test-secret-key-for-integration-tests';

// ============================================================
// Database helpers
// ============================================================

let pool: Pool;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: DATABASE_URL, max: 5 });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) await pool.end();
}

/**
 * Execute a query with tenant context (like the app does).
 */
export async function queryAsTenant(
  tenantId: string,
  sql: string,
  params?: unknown[]
): Promise<any[]> {
  const client = await getPool().connect();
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

/**
 * Execute a platform-level query (no tenant context).
 */
export async function platformQuery(sql: string, params?: unknown[]): Promise<any[]> {
  const { rows } = await getPool().query(sql, params);
  return rows;
}

// ============================================================
// Test Data — IDs
// ============================================================

export const TEST_TENANT_ID = 'aaaaaaaa-test-test-test-aaaaaaaaaaaa';
export const TEST_TENANT_SUBDOMAIN = 'test-center';

export const TEST_USERS = {
  admin: { id: 'bbbbbbbb-0001-test-test-bbbbbbbbbbbb', role: 'Admin', email: 'admin@test.rehabflow.app' },
  physiatrist: { id: 'bbbbbbbb-0002-test-test-bbbbbbbbbbbb', role: 'Physiatrist', email: 'physiatrist@test.rehabflow.app' },
  physiotherapist: { id: 'bbbbbbbb-0003-test-test-bbbbbbbbbbbb', role: 'Physiotherapist', email: 'pt@test.rehabflow.app' },
  nurse: { id: 'bbbbbbbb-0004-test-test-bbbbbbbbbbbb', role: 'Nurse', email: 'nurse@test.rehabflow.app' },
  nurseSupervisor: { id: 'bbbbbbbb-0005-test-test-bbbbbbbbbbbb', role: 'Nurse Supervisor', email: 'ns@test.rehabflow.app' },
  reception: { id: 'bbbbbbbb-0006-test-test-bbbbbbbbbbbb', role: 'Reception', email: 'reception@test.rehabflow.app' },
};

export const TEST_PATIENT_ID = 'cccccccc-0001-test-test-cccccccccccc';
export const TEST_ADMISSION_ID = 'dddddddd-0001-test-test-dddddddddddd';
export const TEST_ROOM_ID = 'eeeeeeee-0001-test-test-eeeeeeeeeeee';

// Second tenant for isolation tests
export const TEST_TENANT_B_ID = 'aaaaaaaa-test-test-test-bbbbbbbbbbbb';

// ============================================================
// JWT Token Generation
// ============================================================

/**
 * Generate a test JWT for a specific role.
 */
export function generateTestToken(
  role: keyof typeof TEST_USERS,
  options?: { tenantId?: string; mfaVerified?: boolean }
): string {
  const user = TEST_USERS[role];
  return jwt.sign(
    {
      sub: user.id,
      tenantId: options?.tenantId || TEST_TENANT_ID,
      email: user.email,
      role: user.role,
      firstName: role.charAt(0).toUpperCase() + role.slice(1),
      lastName: 'Test',
      mfaVerified: options?.mfaVerified ?? true,
      sessionId: crypto.randomUUID(),
    },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h', issuer: 'rehabflow' }
  );
}

// ============================================================
// Seed Test Data
// ============================================================

/**
 * Insert all test fixtures into the database.
 * Call in beforeAll().
 */
export async function seedTestData(): Promise<void> {
  const client = await getPool().connect();
  const passwordHash = await bcrypt.hash('TestPassword123!', 10);

  try {
    await client.query('BEGIN');

    // Tenant A (test)
    await client.query(
      `INSERT INTO tenants (tenant_id, name, subdomain, status, facility_type, location, timezone, phone)
       VALUES ($1, 'Test Center', $2, 'active', 'Acute', 'Test City', 'UTC', '+1-555-0000')
       ON CONFLICT (tenant_id) DO NOTHING`,
      [TEST_TENANT_ID, TEST_TENANT_SUBDOMAIN]
    );

    // Tenant B (for isolation tests)
    await client.query(
      `INSERT INTO tenants (tenant_id, name, subdomain, status, facility_type, location, timezone, phone)
       VALUES ($1, 'Other Center', 'other-center', 'active', 'Sub-Acute', 'Other City', 'UTC', '+1-555-9999')
       ON CONFLICT (tenant_id) DO NOTHING`,
      [TEST_TENANT_B_ID]
    );

    // Users (all 6 roles)
    for (const [key, user] of Object.entries(TEST_USERS)) {
      await client.query(
        `INSERT INTO users (user_id, tenant_id, email, password_hash, first_name, last_name, is_active, mfa_enabled)
         VALUES ($1, $2, $3, $4, $5, 'Test', true, true)
         ON CONFLICT (tenant_id, email) DO NOTHING`,
        [user.id, TEST_TENANT_ID, user.email, passwordHash, key]
      );
      await client.query(
        `INSERT INTO user_roles (user_id, tenant_id, role, assigned_by)
         VALUES ($1, $2, $3, $1)
         ON CONFLICT (user_id, tenant_id) DO NOTHING`,
        [user.id, TEST_TENANT_ID, user.role]
      );
    }

    // Room
    await client.query(
      `INSERT INTO rooms (room_id, tenant_id, room_name, status)
       VALUES ($1, $2, 'Test-101', 'available')
       ON CONFLICT (tenant_id, room_name) DO NOTHING`,
      [TEST_ROOM_ID, TEST_TENANT_ID]
    );

    // Patient
    await client.query(
      `INSERT INTO patients (patient_id, tenant_id, mrn, first_name, last_name, date_of_birth, gender, created_by)
       VALUES ($1, $2, 'TEST-001', 'Test', 'Patient', '1990-01-01', 'Male', $3)
       ON CONFLICT (tenant_id, mrn) DO NOTHING`,
      [TEST_PATIENT_ID, TEST_TENANT_ID, TEST_USERS.reception.id]
    );

    // Clinical profile
    await client.query(
      `INSERT INTO patient_clinical_profiles (tenant_id, patient_id, injury_level, injury_region, injury_completeness, asia_grade, bladder_management, bowel_management, autonomic_dysreflexia_risk, pressure_injury_risk, fim_admission_score)
       VALUES ($1, $2, 'C5', 'cervical', 'incomplete', 'C', 'intermittent_catheterization', 'digital_stimulation', true, true, 45)
       ON CONFLICT (tenant_id, patient_id) DO NOTHING`,
      [TEST_TENANT_ID, TEST_PATIENT_ID]
    );

    // Admission (active_care)
    await client.query(
      `INSERT INTO admissions (admission_id, tenant_id, patient_id, room_id, bed_label, status, admitted_at, activated_at, activated_by, created_by)
       VALUES ($1, $2, $3, $4, 'A', 'active_care', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', $5, $6)
       ON CONFLICT (admission_id) DO NOTHING`,
      [TEST_ADMISSION_ID, TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ROOM_ID, TEST_USERS.physiatrist.id, TEST_USERS.reception.id]
    );

    // Care configuration (activated)
    await client.query(
      `INSERT INTO care_configurations (tenant_id, patient_id, admission_id, is_provisional, configured_by, approved_by, approved_at)
       VALUES ($1, $2, $3, false, $4, $5, NOW())
       ON CONFLICT (tenant_id, admission_id) DO NOTHING`,
      [TEST_TENANT_ID, TEST_PATIENT_ID, TEST_ADMISSION_ID, TEST_USERS.nurse.id, TEST_USERS.physiatrist.id]
    );

    // Update room to occupied
    await client.query(
      `UPDATE rooms SET status = 'occupied' WHERE room_id = $1`,
      [TEST_ROOM_ID]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Clean test data. Call in afterAll().
 */
export async function cleanTestData(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    // Delete in reverse dependency order
    const tables = [
      'notification_deliveries', 'tasks', 'alerts', 'outbox_events',
      'medication_administrations', 'medication_due_instances', 'medication_schedules', 'medications',
      'program_sessions', 'program_exercises', 'program_state_transitions', 'physiotherapy_programs', 'exercise_library',
      'catheterization_logs', 'bowel_routine_logs', 'incontinence_logs', 'fluid_intake_logs', 'nutrition_logs', 'adl_care_logs', 'vital_signs_logs',
      'clinical_assessments', 'patient_report_runs',
      'break_glass_events',
      'care_configurations', 'staff_assignments',
      'admissions',
      'patient_clinical_profiles', 'patients',
      'rooms',
      'user_sessions', 'user_roles', 'users',
    ];

    for (const table of tables) {
      await client.query(`DELETE FROM ${table} WHERE tenant_id IN ($1, $2)`, [TEST_TENANT_ID, TEST_TENANT_B_ID]);
    }

    // Audit logs (can't delete normally — use special approach for tests)
    // In a real test environment, we'd use a test-specific DB
    // For now, leave audit logs (they're append-only by design)

    await client.query('DELETE FROM tenants WHERE tenant_id IN ($1, $2)', [TEST_TENANT_ID, TEST_TENANT_B_ID]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    // Ignore cleanup errors
  } finally {
    client.release();
  }
}
