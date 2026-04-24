/**
 * Per-Tenant Job Runner — runPerTenantJob pattern
 *
 * Iterates all active tenants and runs a callback within
 * a tenant-scoped transaction using SET LOCAL.
 *
 * CRITICAL: No PHI in Redis payloads — IDs and metadata only.
 * Each tenant iteration gets its own DB transaction.
 */
import { Pool, PoolClient } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow',
  min: 2,
  max: 5,
});

export interface TenantJob {
  tenantId: string;
  subdomain: string;
  timezone: string;
}

/**
 * Execute a job function for every active tenant.
 * Each tenant gets its own transaction with SET LOCAL.
 */
export async function runPerTenantJob(
  jobName: string,
  callback: (client: PoolClient, tenant: TenantJob) => Promise<void>
): Promise<{ processed: number; errors: number }> {
  let processed = 0;
  let errors = 0;

  // Get all active tenants (platform-level query, no RLS)
  const { rows: tenants } = await pool.query(
    `SELECT tenant_id, subdomain, timezone FROM tenants WHERE status = 'active'`
  );

  for (const tenant of tenants) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // SET LOCAL ensures tenant context is transaction-scoped (C-2 fix)
      await client.query(`SET LOCAL app.current_tenant_id = $1`, [tenant.tenant_id]);

      await callback(client, {
        tenantId: tenant.tenant_id,
        subdomain: tenant.subdomain,
        timezone: tenant.timezone,
      });

      await client.query('COMMIT');
      processed++;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      errors++;
      console.error(`[WORKER] ${jobName} failed for tenant ${tenant.subdomain}:`, error);
    } finally {
      client.release();
    }
  }

  return { processed, errors };
}

export { pool as workerPool };
