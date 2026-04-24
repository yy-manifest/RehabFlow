/**
 * RBAC Middleware — Role-Based Access Control
 *
 * Enforces clinical authority boundaries per ADR-003:
 * - Admin cannot access clinical data
 * - Reception cannot access sensitive bedside logs
 * - Only Physiatrist can approve programs
 * - Escalation: Nurse → Nurse Supervisor → Physiatrist
 */
import { Request, Response, NextFunction } from 'express';
import { ClinicalRole, AuditAction } from '@rehabflow/shared';

/**
 * Require the authenticated user to have one of the specified roles.
 * If not, returns 403 and logs an unauthorized access attempt.
 */
export function requireRole(...allowedRoles: ClinicalRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'AUTHENTICATION_REQUIRED',
        message: 'You must be authenticated to access this resource',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      // Log unauthorized access attempt
      logUnauthorizedAttempt(req, allowedRoles);

      return res.status(403).json({
        error: 'INSUFFICIENT_ROLE',
        message: 'Your role does not have permission for this action',
        requiredRoles: allowedRoles,
        currentRole: req.user.role,
      });
    }

    next();
  };
}

/**
 * Require a clinical role — blocks Admin and Reception from clinical endpoints.
 * Per System Context: Admin cannot modify clinical data; Reception has no access
 * to sensitive clinical logs.
 */
export function requireClinicalRole() {
  return requireRole(
    ClinicalRole.PHYSIATRIST,
    ClinicalRole.PHYSIOTHERAPIST,
    ClinicalRole.NURSE,
    ClinicalRole.NURSE_SUPERVISOR
  );
}

/**
 * Require bedside log access — only nursing and clinical oversight roles.
 * Blocks Admin and Reception.
 */
export function requireBedsideLogAccess() {
  return requireRole(
    ClinicalRole.NURSE,
    ClinicalRole.NURSE_SUPERVISOR,
    ClinicalRole.PHYSIATRIST
  );
}

/**
 * Require Physiatrist role — for program approval, discharge, etc.
 * This is the highest clinical authority boundary.
 */
export function requirePhysiatrist() {
  return requireRole(ClinicalRole.PHYSIATRIST);
}

/**
 * Require supervisor or above — for escalation handling.
 */
export function requireSupervisorOrAbove() {
  return requireRole(
    ClinicalRole.NURSE_SUPERVISOR,
    ClinicalRole.PHYSIATRIST
  );
}

/**
 * Require Admin role — for user management, tenant settings only.
 */
export function requireAdmin() {
  return requireRole(ClinicalRole.ADMIN);
}

/**
 * Log unauthorized access attempts for audit.
 * Per Audit Trail spec: access denials must be audited.
 */
function logUnauthorizedAttempt(req: Request, requiredRoles: ClinicalRole[]) {
  // This will be picked up by the audit middleware
  // For now, emit a structured log
  console.warn('[RBAC] Unauthorized access attempt:', {
    action: AuditAction.UNAUTHORIZED_ACCESS_ATTEMPT,
    userId: req.user?.userId,
    tenantId: req.user?.tenantId,
    role: req.user?.role,
    requiredRoles,
    path: req.path,
    method: req.method,
    ip: req.ip,
    timestamp: new Date().toISOString(),
  });
}
