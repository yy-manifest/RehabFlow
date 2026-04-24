/**
 * Therapy Program Routes — Programs, approvals
 * All inputs validated via Zod schemas.
 * CRITICAL: Only Physiatrist can approve.
 */
import { Router, Request, Response } from 'express';
import { requireRole, requireClinicalRole, requirePhysiatrist } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { ClinicalRole, AuditAction, ProgramStatus, createProgramSchema, programRejectionSchema } from '@rehabflow/shared';
import { transitionProgram } from '../domain/program-fsm';

export const therapyRoutes = Router();

therapyRoutes.get('/programs', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    const { status, patientId } = req.query;
    let query = `SELECT pp.*, p.first_name, p.last_name,
                        u1.first_name as created_by_name, u2.first_name as physiatrist_name
                 FROM physiotherapy_programs pp
                 JOIN patients p ON pp.patient_id = p.patient_id
                 JOIN users u1 ON pp.created_by = u1.user_id
                 LEFT JOIN users u2 ON pp.physiatrist_id = u2.user_id WHERE 1=1`;
    const params: unknown[] = [];
    let idx = 1;
    if (status) { query += ` AND pp.status = $${idx}`; params.push(status); idx++; }
    if (patientId) { query += ` AND pp.patient_id = $${idx}`; params.push(patientId); idx++; }
    query += ' ORDER BY pp.updated_at DESC';
    const { rows } = await req.db!.query(query, params);
    return res.json({ programs: rows });
  } catch (error) {
    console.error('[THERAPY] List error:', error);
    return res.status(500).json({ error: 'Failed to fetch programs' });
  }
});

therapyRoutes.post('/programs',
  requireRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST),
  validate(createProgramSchema),
  async (req: Request, res: Response) => {
    try {
      const { patientId, admissionId, programName, description, goals, precautions, frequencyPerWeek, durationWeeks, sessionDurationMinutes } = req.body;

      const { rows } = await req.db!.query(
        `INSERT INTO physiotherapy_programs (tenant_id, patient_id, admission_id, program_name, description, goals, precautions, frequency_per_week, duration_weeks, session_duration_minutes, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11) RETURNING program_id`,
        [req.tenant!.tenantId, patientId, admissionId, programName, description || null, JSON.stringify(goals), precautions || null, frequencyPerWeek, durationWeeks, sessionDurationMinutes, req.user!.userId]
      );

      await req.db!.query(
        `INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by)
         VALUES ($1,$2,'draft','draft',$3)`,
        [req.tenant!.tenantId, rows[0].program_id, req.user!.userId]
      );

      await writeAuditLog(req, { action: AuditAction.PROGRAM_CREATED, resourceType: 'program', resourceId: rows[0].program_id, patientId });
      return res.status(201).json({ programId: rows[0].program_id });
    } catch (error) {
      console.error('[THERAPY] Create error:', error);
      return res.status(500).json({ error: 'Failed to create program' });
    }
  }
);

therapyRoutes.post('/programs/:id/submit',
  requireRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST),
  async (req: Request, res: Response) => {
    try {
      const result = await transitionProgram(req.db!, {
        programId: req.params.id, toStatus: ProgramStatus.PENDING_APPROVAL,
        actorUserId: req.user!.userId, actorRole: req.user!.role,
      });
      if (!result.success) return res.status(400).json({ error: result.error });
      await writeAuditLog(req, { action: AuditAction.PROGRAM_SUBMITTED, resourceType: 'program', resourceId: req.params.id });
      return res.json({ status: 'pending_approval' });
    } catch (error) {
      console.error('[THERAPY] Submit error:', error);
      return res.status(500).json({ error: 'Failed to submit program' });
    }
  }
);

therapyRoutes.post('/programs/:id/approve', requirePhysiatrist(), async (req: Request, res: Response) => {
  try {
    const result = await transitionProgram(req.db!, {
      programId: req.params.id, toStatus: ProgramStatus.APPROVED,
      actorUserId: req.user!.userId, actorRole: req.user!.role, reason: req.body.reason,
    });
    if (!result.success) return res.status(400).json({ error: result.error });
    await writeAuditLog(req, { action: AuditAction.PROGRAM_APPROVED, resourceType: 'program', resourceId: req.params.id });
    return res.json({ status: 'approved', message: 'Program activated.' });
  } catch (error) {
    console.error('[THERAPY] Approve error:', error);
    return res.status(500).json({ error: 'Failed to approve program' });
  }
});

therapyRoutes.post('/programs/:id/reject', requirePhysiatrist(), validate(programRejectionSchema), async (req: Request, res: Response) => {
  try {
    const result = await transitionProgram(req.db!, {
      programId: req.params.id, toStatus: ProgramStatus.REJECTED,
      actorUserId: req.user!.userId, actorRole: req.user!.role, reason: req.body.reason,
    });
    if (!result.success) return res.status(400).json({ error: result.error });
    await writeAuditLog(req, { action: AuditAction.PROGRAM_REJECTED, resourceType: 'program', resourceId: req.params.id });
    return res.json({ status: 'rejected' });
  } catch (error) {
    console.error('[THERAPY] Reject error:', error);
    return res.status(500).json({ error: 'Failed to reject program' });
  }
});
