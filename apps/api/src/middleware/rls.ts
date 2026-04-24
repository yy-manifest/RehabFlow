/**
 * RLS Context Middleware
 *
 * Attaches a tenant-scoped database client to each request.
 * Uses SET LOCAL to ensure RLS context is transaction-bound.
 * Client is released after response completes.
 *
 * CRITICAL: This middleware MUST run after tenant + auth middleware.
 * It creates the per-request DB client that all route handlers use.
 */
import { Request, Response, NextFunction } from 'express';
import { PoolClient } from 'pg';
import { getClient, setTenantContext } from '../db/pool';

declare global {
  namespace Express {
    interface Request {
      db?: PoolClient;
      dbReady?: boolean;
    }
  }
}

/**
 * RLS middleware — creates a dedicated, tenant-scoped DB client per request.
 *
 * Usage in route handlers:
 *   const { rows } = await req.db!.query('SELECT * FROM patients');
 *   // RLS automatically filters to current tenant
 */
export function rlsMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.tenant || !req.user) {
      return next(); // Let upstream middleware handle missing context
    }

    let client: PoolClient | undefined;

    try {
      client = await getClient();

      // Begin transaction + set tenant context with SET LOCAL
      await client.query('BEGIN');
      await setTenantContext(client, req.tenant.tenantId, req.user.userId);

      req.db = client;
      req.dbReady = true;

      // Clean up when response finishes
      const cleanup = async () => {
        if (client) {
          try {
            await client.query('COMMIT');
          } catch {
            try {
              await client.query('ROLLBACK');
            } catch {
              // Connection may already be broken
            }
          } finally {
            client.release();
          }
        }
        // Remove listeners to prevent memory leaks
        res.removeListener('finish', cleanup);
        res.removeListener('close', cleanup);
        res.removeListener('error', cleanup);
      };

      res.on('finish', cleanup);
      res.on('close', cleanup);
      res.on('error', cleanup);

      next();
    } catch (error) {
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback error
        }
        client.release();
      }
      console.error('[RLS] Failed to establish tenant context:', error);
      return res.status(500).json({
        error: 'DATABASE_ERROR',
        message: 'Unable to establish secure database context',
      });
    }
  };
}
