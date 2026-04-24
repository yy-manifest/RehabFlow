/**
 * Session Routes — Scheduling, execution, tracking
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireRole, requireClinicalRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import {
  ClinicalRole, AuditAction, paginationSchema,
  scheduleSessionSchema, generateSessionsSchema,
  completeSessionSchema, cancelSessionSchema, missedSessionSchema, reassignSessionSchema,
} from '@rehabflow/shared';
import { scheduleSession, generateProgramSessions, getTherapistAvailability } from '../domain/session-scheduler';

export const sessionRoutes = Router();

sessionRoutes.get('/', requireClinicalRole(), validate(paginationSchema, 'query'), async (req: Request, res: Response) => {
  try {
    const { date, startDate, endDate, therapistId, patientId, status } = req.query;
    const { page, limit } = (req as any).validatedQuery || { page: 1, limit: 50 };
    const offset = (page - 1) * limit;

    let query = `SELECT ps.*, p.first_name as patient_first, p.last_name as patient_last, r.room_name,
                        u.first_name as therapist_first, u.last_name as therapist_last, pp.program_name
                 FROM program_sessions ps
                 JOIN patients p ON ps.patient_id = p.patient_id
                 LEFT JOIN admissions a ON ps.admission_id = a.admission_id
                 LEFT JOIN rooms r ON a.room_id = r.room_id
                 JOIN users u ON ps.assigned_physiotherapist = u.user_id
                 LEFT JOIN physiotherapy_programs pp ON ps.program_id = pp.program_id WHERE 1=1`;
    const params: unknown[] = [];
    let idx = 1;

    if (date) { query += ` AND ps.scheduled_start::date = $${idx}::date`; params.push(date); idx++; }
    if (startDate) { query += ` AND ps.scheduled_start >= $${idx}::timestamptz`; params.push(startDate); idx++; }
    if (endDate) { query += ` AND ps.scheduled_start <= $${idx}::timestamptz`; params.push(endDate); idx++; }
    if (therapistId) { query += ` AND ps.assigned_physiotherapist = $${idx}`; params.push(therapistId); idx++; }
    if (patientId) { query += ` AND ps.patient_id = $${idx}`; params.push(patientId); idx++; }
    if (status) { query += ` AND ps.status = $${idx}`; params.push(status); idx++; }

    query += ` ORDER BY ps.scheduled_start ASC LIMIT $${idx} OFFSET $${idx + 1}`;
    params.push(limit, offset);
    const { rows } = await req.db!.query(query, params);
    const { rows: countRows } = await req.db!.query(
      date ? `SELECT COUNT(*) FROM program_sessions WHERE scheduled_start::date = $1::date` : `SELECT COUNT(*) FROM program_sessions`,
      date ? [date] : []
    );
    return res.json({ sessions: rows, total: parseInt(countRows[0].count), page, limit });
  } catch (error) { console.error('[SESSIONS] List error:', error); return res.status(500).json({ error: 'Failed to fetch sessions' }); }
});

sessionRoutes.get('/today', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { rows } = await req.db!.query(
      `SELECT ps.*, p.first_name as patient_first, p.last_name as patient_last, r.room_name,
              u.first_name as therapist_first, u.last_name as therapist_last, pp.program_name
       FROM program_sessions ps JOIN patients p ON ps.patient_id = p.patient_id
       LEFT JOIN admissions a ON ps.admission_id = a.admission_id LEFT JOIN rooms r ON a.room_id = r.room_id
       JOIN users u ON ps.assigned_physiotherapist = u.user_id
       LEFT JOIN physiotherapy_programs pp ON ps.program_id = pp.program_id
       WHERE ps.scheduled_start::date = $1::date ORDER BY ps.scheduled_start ASC`, [today]
    );
    return res.json({ sessions: rows, date: today });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch today schedule' }); }
});

sessionRoutes.get('/my', requireRole(ClinicalRole.PHYSIOTHERAPIST), async (req: Request, res: Response) => {
  try {
    const { date, status } = req.query;
    let query = `SELECT ps.*, p.first_name as patient_first, p.last_name as patient_last, r.room_name, pp.program_name
                 FROM program_sessions ps JOIN patients p ON ps.patient_id = p.patient_id
                 LEFT JOIN admissions a ON ps.admission_id = a.admission_id LEFT JOIN rooms r ON a.room_id = r.room_id
                 LEFT JOIN physiotherapy_programs pp ON ps.program_id = pp.program_id
                 WHERE ps.assigned_physiotherapist = $1`;
    const params: unknown[] = [req.user!.userId]; let idx = 2;
    if (date) { query += ` AND ps.scheduled_start::date = $${idx}::date`; params.push(date); idx++; }
    if (status) { query += ` AND ps.status = $${idx}`; params.push(status); idx++; }
    query += ` ORDER BY ps.scheduled_start ASC`;
    const { rows } = await req.db!.query(query, params);
    return res.json({ sessions: rows });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch my sessions' }); }
});

sessionRoutes.get('/therapist/:id/availability', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ error: 'date query parameter required' });
    const result = await getTherapistAvailability(req.db!, req.params.id, date as string);
    return res.json(result);
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch availability' }); }
});

sessionRoutes.post('/',
  requireRole(ClinicalRole.RECEPTION, ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR),
  validate(scheduleSessionSchema),
  async (req: Request, res: Response) => {
    try {
      const { programId, patientId, admissionId, assignedPhysiotherapist, scheduledStart, scheduledEnd, sessionType } = req.body;
      const result = await scheduleSession(req.db!, {
        programId, patientId, admissionId, assignedPhysiotherapist,
        scheduledStart, scheduledEnd, sessionType, createdBy: req.user!.userId, tenantId: req.tenant!.tenantId,
      });
      if (!result.success) return res.status(result.conflicts?.length ? 409 : 400).json({ error: result.error, conflicts: result.conflicts });
      await writeAuditLog(req, { action: AuditAction.SESSION_SCHEDULED, resourceType: 'session', resourceId: result.sessionId, patientId, details: { scheduledStart, scheduledEnd } });
      return res.status(201).json({ sessionId: result.sessionId });
    } catch (error) { console.error('[SESSIONS] Schedule error:', error); return res.status(500).json({ error: 'Failed to schedule session' }); }
  }
);

sessionRoutes.post('/generate',
  requireRole(ClinicalRole.RECEPTION, ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST),
  validate(generateSessionsSchema),
  async (req: Request, res: Response) => {
    try {
      const { programId, startDate } = req.body;
      const result = await generateProgramSessions(req.db!, programId, startDate, req.tenant!.tenantId, req.user!.userId);
      return res.json({ created: result.created, conflicts: result.conflicts, errors: result.errors.length > 0 ? result.errors : undefined });
    } catch (error) { console.error('[SESSIONS] Generate error:', error); return res.status(500).json({ error: 'Failed to generate sessions' }); }
  }
);

sessionRoutes.post('/:id/start', requireRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST), async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `UPDATE program_sessions SET status = 'in_progress', actual_start = NOW(), last_updated_by = $1, updated_at = NOW()
       WHERE session_id = $2 AND status = 'scheduled' RETURNING session_id, patient_id`, [req.user!.userId, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Session not found or not scheduled' });
    await writeAuditLog(req, { action: AuditAction.SESSION_STARTED, resourceType: 'session', resourceId: req.params.id, patientId: rows[0].patient_id });
    return res.json({ status: 'in_progress', startedAt: new Date().toISOString() });
  } catch (error) { return res.status(500).json({ error: 'Failed to start session' }); }
});

sessionRoutes.post('/:id/complete', requireRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST), validate(completeSessionSchema), async (req: Request, res: Response) => {
  try {
    const { completionNote, progressNotes } = req.body;
    const { rows } = await req.db!.query(
      `UPDATE program_sessions SET status = 'completed', actual_end = NOW(), completion_note = $1, progress_notes = $2,
       last_updated_by = $3, updated_at = NOW() WHERE session_id = $4 AND status IN ('scheduled','in_progress') RETURNING session_id, patient_id`,
      [completionNote || null, progressNotes || null, req.user!.userId, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Session not found or already completed' });
    await writeAuditLog(req, { action: AuditAction.SESSION_COMPLETED, resourceType: 'session', resourceId: req.params.id, patientId: rows[0].patient_id });
    return res.json({ status: 'completed' });
  } catch (error) { return res.status(500).json({ error: 'Failed to complete session' }); }
});

sessionRoutes.post('/:id/cancel',
  requireRole(ClinicalRole.RECEPTION, ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR),
  validate(cancelSessionSchema),
  async (req: Request, res: Response) => {
    try {
      const { rows } = await req.db!.query(
        `UPDATE program_sessions SET status = 'cancelled', cancellation_reason = $1, last_updated_by = $2, updated_at = NOW()
         WHERE session_id = $3 AND status IN ('scheduled','in_progress') RETURNING session_id, patient_id`,
        [req.body.cancellationReason, req.user!.userId, req.params.id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Session not found or already completed' });
      await writeAuditLog(req, { action: AuditAction.SESSION_CANCELLED, resourceType: 'session', resourceId: req.params.id, patientId: rows[0].patient_id, details: { reason: req.body.cancellationReason } });
      return res.json({ status: 'cancelled' });
    } catch (error) { return res.status(500).json({ error: 'Failed to cancel session' }); }
  }
);

sessionRoutes.post('/:id/missed',
  requireRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR),
  validate(missedSessionSchema),
  async (req: Request, res: Response) => {
    try {
      const { rows } = await req.db!.query(
        `UPDATE program_sessions SET status = 'missed', missed_reason = $1, last_updated_by = $2, updated_at = NOW()
         WHERE session_id = $3 AND status IN ('scheduled','in_progress') RETURNING session_id, patient_id, admission_id`,
        [req.body.missedReason, req.user!.userId, req.params.id]);
      if (rows.length === 0) return res.status(404).json({ error: 'Session not found' });

      await req.db!.query(
        `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, title, description, care_type)
         VALUES ($1,$2,$3,'session_missed','high','active','Therapy session missed',$4,'therapy')`,
        [req.tenant!.tenantId, rows[0].patient_id, rows[0].admission_id, `Missed: ${req.body.missedReason}`]);

      await writeAuditLog(req, { action: AuditAction.SESSION_MISSED, resourceType: 'session', resourceId: req.params.id, patientId: rows[0].patient_id, details: { reason: req.body.missedReason } });
      return res.json({ status: 'missed', alertCreated: true });
    } catch (error) { return res.status(500).json({ error: 'Failed to mark session as missed' }); }
  }
);

sessionRoutes.post('/:id/reassign',
  requireRole(ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST),
  validate(reassignSessionSchema),
  async (req: Request, res: Response) => {
    try {
      const { newTherapistId, reason } = req.body;
      const { rows: session } = await req.db!.query(`SELECT scheduled_start, scheduled_end FROM program_sessions WHERE session_id = $1`, [req.params.id]);
      if (session.length === 0) return res.status(404).json({ error: 'Session not found' });

      const { rows: conflicts } = await req.db!.query(
        `SELECT session_id FROM program_sessions WHERE assigned_physiotherapist = $1 AND status NOT IN ('cancelled','missed')
         AND tstzrange(scheduled_start, scheduled_end) && tstzrange($2::timestamptz, $3::timestamptz)`,
        [newTherapistId, session[0].scheduled_start, session[0].scheduled_end]);
      if (conflicts.length > 0) return res.status(409).json({ error: 'New therapist has a conflicting session' });

      const { rows: updated } = await req.db!.query(
        `UPDATE program_sessions SET assigned_physiotherapist = $1, last_updated_by = $2, updated_at = NOW()
         WHERE session_id = $3 AND status = 'scheduled' RETURNING session_id, patient_id`,
        [newTherapistId, req.user!.userId, req.params.id]);
      if (updated.length === 0) return res.status(400).json({ error: 'Can only reassign scheduled sessions' });

      await writeAuditLog(req, { action: AuditAction.TASK_REASSIGNED, resourceType: 'session', resourceId: req.params.id, patientId: updated[0].patient_id, details: { newTherapistId, reason } });
      return res.json({ status: 'reassigned' });
    } catch (error) { return res.status(500).json({ error: 'Failed to reassign session' }); }
  }
);
