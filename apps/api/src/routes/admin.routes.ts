/**
 * Admin Routes — User management, tenant settings
 * All inputs validated via Zod schemas.
 * Admin is NOT a clinical superuser.
 */
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { requireAdmin } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { ClinicalRole, AuditAction, createUserSchema } from '@rehabflow/shared';

export const adminRoutes = Router();

adminRoutes.get('/users', requireAdmin(), async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `SELECT u.user_id, u.email, u.first_name, u.last_name, u.is_active,
              u.mfa_enabled, u.last_login_at, ur.role
       FROM users u JOIN user_roles ur ON u.user_id = ur.user_id AND u.tenant_id = ur.tenant_id
       ORDER BY u.last_name, u.first_name`);
    return res.json({ users: rows });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch users' }); }
});

adminRoutes.post('/users', requireAdmin(), validate(createUserSchema), async (req: Request, res: Response) => {
  try {
    const { email, password, firstName, lastName, phone, role } = req.body;
    const passwordHash = await bcrypt.hash(password, 12);

    const { rows } = await req.db!.query(
      `INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, phone)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING user_id`,
      [req.tenant!.tenantId, email, passwordHash, firstName, lastName, phone || null]);

    await req.db!.query(
      `INSERT INTO user_roles (user_id, tenant_id, role, assigned_by) VALUES ($1,$2,$3,$4)`,
      [rows[0].user_id, req.tenant!.tenantId, role, req.user!.userId]);

    await writeAuditLog(req, { action: AuditAction.USER_CREATED, resourceType: 'user', resourceId: rows[0].user_id, details: { role, email } });
    return res.status(201).json({ userId: rows[0].user_id });
  } catch (error: any) {
    if (error.constraint) return res.status(409).json({ error: 'Email already exists in this center' });
    console.error('[ADMIN] Create user error:', error);
    return res.status(500).json({ error: 'Failed to create user' });
  }
});
