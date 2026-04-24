/**
 * Audit Middleware
 *
 * Provides audit logging utilities for route handlers.
 * Audit writes happen in the SAME transaction as the action (§4.3).
 * If the audit write fails, the entire action rolls back.
 */
import { Request } from 'express';
import { AuditAction } from '@rehabflow/shared';

export interface AuditEntry {
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  patientId?: string;
  details?: Record<string, unknown>;
  correlationId?: string;
}

/**
 * Write an audit log entry using the request's tenant-scoped DB client.
 * MUST be called within the same transaction as the action being audited.
 */
export async function writeAuditLog(req: Request, entry: AuditEntry): Promise<void> {
  if (!req.db || !req.user || !req.tenant) {
    console.error('[AUDIT] Cannot write audit log — missing request context');
    throw new Error('Audit write requires authenticated, tenant-scoped request context');
  }

  await req.db.query(
    `INSERT INTO audit_logs (
      tenant_id, user_id, action, resource_type, resource_id,
      patient_id, details, ip_address, user_agent, correlation_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      req.tenant.tenantId,
      req.user.userId,
      entry.action,
      entry.resourceType || null,
      entry.resourceId || null,
      entry.patientId || null,
      JSON.stringify(entry.details || {}),
      req.ip || null,
      req.headers['user-agent'] || null,
      entry.correlationId || null,
    ]
  );
}

/**
 * Write a platform-level security event (no tenant scope).
 * Used for cross-tenant attempts, pre-auth events, etc.
 */
export async function writePlatformSecurityEvent(
  eventType: string,
  severity: string,
  details: Record<string, unknown>,
  req?: Request
): Promise<void> {
  // Use pool directly since this is platform-level (no tenant RLS)
  const { platformQuery } = await import('../db/pool');

  await platformQuery(
    `INSERT INTO platform_security_events (
      event_type, severity, source_ip, user_agent,
      attempted_tenant_id, attempted_user_id, details
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      eventType,
      severity,
      req?.ip || null,
      req?.headers['user-agent'] || null,
      details.tenantId || null,
      details.userId || null,
      JSON.stringify(details),
    ]
  );
}
