/**
 * Tenant Resolution Middleware
 *
 * SECURITY CRITICAL:
 * - Resolves tenant from subdomain ONLY (never from headers)
 * - Strips any client-provided x-tenant-id header (H-2)
 * - Attaches tenant context to request
 * - Rejects requests to unknown/inactive tenants
 */
import { Request, Response, NextFunction } from 'express';
import { platformQuery } from '../db/pool';

export interface TenantContext {
  tenantId: string;
  subdomain: string;
  name: string;
  status: string;
  timezone: string;
  facilityType: string;
}

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      tenant?: TenantContext;
    }
  }
}

const BASE_DOMAIN = process.env.BASE_DOMAIN || 'localhost:3000';

// Tenant cache (short TTL — 60s to balance performance vs freshness)
const tenantCache = new Map<string, { tenant: TenantContext; expires: number }>();
const CACHE_TTL_MS = 60_000;

/**
 * Extract subdomain from the Host header.
 * Production: cityrehab.rehabflow.app → cityrehab
 * Development: cityrehab.localhost:3000 → cityrehab
 */
function extractSubdomain(host: string): string | null {
  // Remove port for comparison
  const hostWithoutPort = host.split(':')[0];
  const baseDomainWithoutPort = BASE_DOMAIN.split(':')[0];

 if (hostWithoutPort === baseDomainWithoutPort) {
    return null; // Platform root, no tenant
}

// DEV MODE: treat bare localhost as default tenant
if (process.env.NODE_ENV !== 'production' && hostWithoutPort === 'localhost') {
    return process.env.DEV_TENANT_SUBDOMAIN || 'cairo-rehab';
}


  // Extract subdomain: {subdomain}.{baseDomain}
  const suffix = '.' + baseDomainWithoutPort;
  if (hostWithoutPort.endsWith(suffix)) {
    const subdomain = hostWithoutPort.slice(0, -suffix.length);
    if (subdomain && !subdomain.includes('.')) {
      return subdomain;
    }
  }

  // Dev mode: check for {subdomain}.localhost
  if (hostWithoutPort.endsWith('.localhost')) {
    return hostWithoutPort.replace('.localhost', '');
  }

  return null;
}

/**
 * Resolve tenant from database by subdomain.
 */
async function resolveTenant(subdomain: string): Promise<TenantContext | null> {
  // Check cache first
  const cached = tenantCache.get(subdomain);
  if (cached && cached.expires > Date.now()) {
    return cached.tenant;
  }

  const { rows } = await platformQuery(
    `SELECT tenant_id, subdomain, name, status, timezone, facility_type
     FROM tenants WHERE subdomain = $1 LIMIT 1`,
    [subdomain]
  );

  if (rows.length === 0) return null;

  const row = rows[0];
  const tenant: TenantContext = {
    tenantId: row.tenant_id,
    subdomain: row.subdomain,
    name: row.name,
    status: row.status,
    timezone: row.timezone,
    facilityType: row.facility_type,
  };

  // Cache it
  tenantCache.set(subdomain, { tenant, expires: Date.now() + CACHE_TTL_MS });

  return tenant;
}

/**
 * Tenant resolution middleware.
 * Must be applied before auth and all tenant-scoped routes.
 */
export function tenantMiddleware(options?: { required?: boolean }) {
  const required = options?.required ?? true;

  return async (req: Request, res: Response, next: NextFunction) => {
    // SECURITY: Strip any client-provided tenant header (H-2)
    delete req.headers['x-tenant-id'];

    const host = req.headers.host || '';
    const subdomain = extractSubdomain(host);

    if (!subdomain) {
      if (required) {
        return res.status(400).json({
          error: 'TENANT_REQUIRED',
          message: 'Tenant context is required. Access via {subdomain}.rehabflow.app',
        });
      }
      return next(); // Allow platform-level routes without tenant
    }

    try {
      const tenant = await resolveTenant(subdomain);

      if (!tenant) {
        return res.status(404).json({
          error: 'TENANT_NOT_FOUND',
          message: 'Unknown rehabilitation center',
        });
      }

      if (tenant.status !== 'active') {
        return res.status(403).json({
          error: 'TENANT_INACTIVE',
          message: `This center is currently ${tenant.status}`,
        });
      }

      // Attach tenant to request
      req.tenant = tenant;
      next();
    } catch (error) {
      console.error('[TENANT] Resolution error:', error);
      return res.status(500).json({
        error: 'TENANT_RESOLUTION_FAILED',
        message: 'Unable to resolve rehabilitation center',
      });
    }
  };
}

/** Clear tenant cache (useful for tests) */
export function clearTenantCache() {
  tenantCache.clear();
}
