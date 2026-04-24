/**
 * Alert and Task Routes — Active care surfacing
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireClinicalRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { AuditAction, alertListQuerySchema, resolveAlertSchema, dismissAlertSchema } from '@rehabflow/shared';

export const alertRoutes = Router();

alertRoutes.get('/', requireClinicalRole(), validate(alertListQuerySchema, 'query'), async (req: Request, res: Response) => {
  try {
    const { status = 'active', priority, patientId, page, limit } = (req as any).validatedQuery;
    const offset = (page - 1) * limit;

    let query = `SELECT a.*, p.first_name, p.last_name, r.room_name
                 FROM alerts a JOIN patients p ON a.patient_id = p.patient_id
                 LEFT JOIN admissions adm ON a.admission_id = adm.admission_id
                 LEFT JOIN rooms r ON adm.room_id = r.room_id WHERE a.status = $1`;
    const params: unknown[] = [status]; let idx = 2;
    if (priority) { query += ` AND a.priority = $${idx}`; params.push(priority); idx++; }
    if (patientId) { query += ` AND a.patient_id = $${idx}`; params.push(patientId); idx++; }
    query += ` ORDER BY CASE a.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, a.created_at DESC`;
    query += ` LIMIT $${idx} OFFSET $${idx+1}`; params.push(limit, offset);

    const { rows } = await req.db!.query(query, params);
    return res.json({ alerts: rows });
  } catch (error) { console.error('[ALERTS] List error:', error); return res.status(500).json({ error: 'Failed to fetch alerts' }); }
});

alertRoutes.post('/:id/acknowledge', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    await req.db!.query(
      `UPDATE alerts SET status = 'acknowledged', acknowledged_by = $1, acknowledged_at = NOW(), updated_at = NOW()
       WHERE alert_id = $2 AND status = 'active'`, [req.user!.userId, req.params.id]);
    await writeAuditLog(req, { action: AuditAction.ALERT_ACKNOWLEDGED, resourceType: 'alert', resourceId: req.params.id });
    return res.json({ status: 'acknowledged' });
  } catch (error) { return res.status(500).json({ error: 'Failed to acknowledge alert' }); }
});

alertRoutes.post('/:id/resolve', requireClinicalRole(), validate(resolveAlertSchema), async (req: Request, res: Response) => {
  try {
    await req.db!.query(
      `UPDATE alerts SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), resolution_notes = $2, updated_at = NOW()
       WHERE alert_id = $3`, [req.user!.userId, req.body.resolutionNotes || null, req.params.id]);
    await writeAuditLog(req, { action: AuditAction.ALERT_RESOLVED, resourceType: 'alert', resourceId: req.params.id });
    return res.json({ status: 'resolved' });
  } catch (error) { return res.status(500).json({ error: 'Failed to resolve alert' }); }
});

alertRoutes.post('/:id/dismiss', requireClinicalRole(), validate(dismissAlertSchema), async (req: Request, res: Response) => {
  try {
    await req.db!.query(
      `UPDATE alerts SET status = 'dismissed', dismissed_by = $1, dismissed_at = NOW(), dismiss_reason = $2, updated_at = NOW()
       WHERE alert_id = $3`, [req.user!.userId, req.body.dismissReason, req.params.id]);
    return res.json({ status: 'dismissed' });
  } catch (error) { return res.status(500).json({ error: 'Failed to dismiss alert' }); }
});

alertRoutes.get('/tasks', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `SELECT t.*, p.first_name, p.last_name FROM tasks t
       LEFT JOIN patients p ON t.patient_id = p.patient_id
       WHERE (t.assigned_to_user = $1 OR t.assigned_to_role = $2)
         AND t.status IN ('pending','in_progress')
       ORDER BY CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, t.due_at ASC`,
      [req.user!.userId, req.user!.role]);
    return res.json({ tasks: rows });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch tasks' }); }
});

alertRoutes.get('/notifications', async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `SELECT * FROM notification_deliveries WHERE recipient_user_id = $1 AND is_read = false ORDER BY created_at DESC LIMIT 50`,
      [req.user!.userId]);
    return res.json({ notifications: rows, unreadCount: rows.length });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch notifications' }); }
});
