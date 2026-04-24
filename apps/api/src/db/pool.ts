/**
 * PostgreSQL Connection Pool — RehabFlow
 *
 * CRITICAL SECURITY DESIGN:
 * - Per-request dedicated client (not shared across requests)
 * - SET LOCAL app.current_tenant_id per transaction
 * - Prevents connection-pool RLS context leakage (C-2)
 * - Client released after response completes
 */
import { Pool, PoolClient } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow',
  min: parseInt(process.env.DATABASE_POOL_MIN || '2'),
  max: parseInt(process.env.DATABASE_POOL_MAX || '10'),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected pool error:', err.message);
});

/**
 * Get a dedicated client for a request.
 * The caller MUST release the client after use.
 */
export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

/**
 * Set tenant context on a client using SET LOCAL.
 * MUST be called inside a transaction (BEGIN...COMMIT).
 * SET LOCAL ensures the setting only applies within the current transaction.
 */
export async function setTenantContext(
  client: PoolClient,
  tenantId: string,
  userId?: string
): Promise<void> {
  // SET LOCAL is transaction-scoped — prevents leakage
  await client.query(`SET LOCAL app.current_tenant_id = $1`, [tenantId]);
  if (userId) {
    await client.query(`SET LOCAL app.current_user_id = $1`, [userId]);
  }
}

/**
 * Execute a callback within a tenant-scoped transaction.
 * Automatically handles BEGIN, SET LOCAL, COMMIT/ROLLBACK, and client release.
 */
export async function withTenantTransaction<T>(
  tenantId: string,
  userId: string | undefined,
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await setTenantContext(client, tenantId, userId);
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Simple query (no tenant context — for platform-level operations only)
 */
export async function platformQuery(text: string, params?: unknown[]) {
  return pool.query(text, params);
}

export { pool };
export default pool;
