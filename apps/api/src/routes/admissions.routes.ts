/**
 * Admission Routes — Intake → Configure → Activate → Discharge
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireRole, requirePhysiatrist, requireClinicalRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import {
  ClinicalRole, AuditAction,
  createAdmissionSchema, careConfigurationSchema, dischargeSchema,
} from '@rehabflow/shared';

export const admissionRoutes = Router();

/**
 * POST /admissions
 */
admissionRoutes.post(
  '/',
  requireRole(ClinicalRole.RECEPTION, ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST),
  validate(createAdmissionSchema),
  async (req: Request, res: Response) => {
    try {
      const { patientId, roomId, bedLabel, transferFrom, transferNotes } = req.body;

      if (roomId) {
        const { rows: rooms } = await req.db!.query(
          `SELECT status FROM rooms WHERE room_id = $1 FOR UPDATE`, [roomId]);
        if (rooms.length === 0) return res.status(404).json({ error: 'Room not found' });
        if (rooms[0].status !== 'available') return res.status(409).json({ error: 'Room is not available' });
      }

      const { rows } = await req.db!.query(
        `INSERT INTO admissions (tenant_id, patient_id, room_id, bed_label, status, transfer_from, transfer_notes, created_by)
         VALUES ($1,$2,$3,$4,'intake',$5,$6,$7) RETURNING admission_id`,
        [req.tenant!.tenantId, patientId, roomId || null, bedLabel || null, transferFrom || null, transferNotes || null, req.user!.userId]
      );

      if (roomId) {
        await req.db!.query(`UPDATE rooms SET status = 'occupied', updated_at = NOW() WHERE room_id = $1`, [roomId]);
      }

      await writeAuditLog(req, { action: AuditAction.ADMISSION_CREATED, resourceType: 'admission', resourceId: rows[0].admission_id, patientId });
      return res.status(201).json({ admissionId: rows[0].admission_id });
    } catch (error: any) {
      if (error.constraint === 'one_active_admission_per_patient')
        return res.status(409).json({ error: 'Patient already has an active admission' });
      console.error('[ADMISSIONS] Create error:', error);
      return res.status(500).json({ error: 'Failed to create admission' });
    }
  }
);

/**
 * POST /admissions/:id/configure
 */
admissionRoutes.post(
  '/:id/configure',
  requireClinicalRole(),
  validate(careConfigurationSchema),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const {
        catheterizationIntervalMin, bowelRoutineIntervalMin,
        vitalSignsIntervalMin, positioningIntervalMin,
        bpSystolicHigh, bpSystolicCritical, bpDiastolicHigh,
      } = req.body;

      const { rows: admissions } = await req.db!.query(
        `SELECT patient_id, status FROM admissions WHERE admission_id = $1`, [id]);
      if (admissions.length === 0) return res.status(404).json({ error: 'Admission not found' });
      if (!['intake', 'admitted'].includes(admissions[0].status))
        return res.status(409).json({ error: 'Admission is not in configurable state' });

      const { rows } = await req.db!.query(
        `INSERT INTO care_configurations (
          tenant_id, patient_id, admission_id,
          catheterization_interval_min, bowel_routine_interval_min,
          vital_signs_interval_min, positioning_interval_min,
          bp_systolic_high, bp_systolic_critical, bp_diastolic_high,
          is_provisional, configured_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11)
        ON CONFLICT (tenant_id, admission_id) DO UPDATE SET
          catheterization_interval_min = EXCLUDED.catheterization_interval_min,
          bowel_routine_interval_min = EXCLUDED.bowel_routine_interval_min,
          vital_signs_interval_min = EXCLUDED.vital_signs_interval_min,
          positioning_interval_min = EXCLUDED.positioning_interval_min,
          bp_systolic_high = EXCLUDED.bp_systolic_high,
          bp_systolic_critical = EXCLUDED.bp_systolic_critical,
          bp_diastolic_high = EXCLUDED.bp_diastolic_high,
          configured_by = EXCLUDED.configured_by, updated_at = NOW()
        RETURNING config_id`,
        [
          req.tenant!.tenantId, admissions[0].patient_id, id,
          catheterizationIntervalMin, bowelRoutineIntervalMin,
          vitalSignsIntervalMin, positioningIntervalMin,
          bpSystolicHigh, bpSystolicCritical, bpDiastolicHigh,
          req.user!.userId,
        ]
      );

      return res.json({ configId: rows[0].config_id, status: 'provisional' });
    } catch (error) {
      console.error('[ADMISSIONS] Configure error:', error);
      return res.status(500).json({ error: 'Failed to configure care' });
    }
  }
);

/**
 * POST /admissions/:id/activate — Physiatrist only
 */
admissionRoutes.post('/:id/activate', requirePhysiatrist(), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { rows: admissions } = await req.db!.query(
      `SELECT admission_id, patient_id, status FROM admissions WHERE admission_id = $1 FOR UPDATE`, [id]);
    if (admissions.length === 0) return res.status(404).json({ error: 'Admission not found' });
    if (admissions[0].status === 'active_care') return res.status(409).json({ error: 'Already activated' });
    if (!['intake', 'admitted'].includes(admissions[0].status))
      return res.status(409).json({ error: 'Cannot activate from current status' });

    const { rows: configs } = await req.db!.query(
      `SELECT config_id FROM care_configurations WHERE admission_id = $1`, [id]);
    if (configs.length === 0)
      return res.status(400).json({ error: 'CONFIGURATION_REQUIRED', message: 'Care configuration must be set before activation' });

    await req.db!.query(
      `UPDATE admissions SET status = 'active_care', activated_at = NOW(), activated_by = $1,
       admitted_at = COALESCE(admitted_at, NOW()), updated_at = NOW() WHERE admission_id = $2`,
      [req.user!.userId, id]
    );
    await req.db!.query(
      `UPDATE care_configurations SET is_provisional = false, approved_by = $1, approved_at = NOW(), updated_at = NOW()
       WHERE admission_id = $2`, [req.user!.userId, id]
    );

    await writeAuditLog(req, {
      action: AuditAction.ADMISSION_ACTIVATED, resourceType: 'admission',
      resourceId: id, patientId: admissions[0].patient_id,
      details: { activatedBy: req.user!.userId, role: req.user!.role },
    });

    return res.json({ status: 'active_care', message: 'Care engine activated', activatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[ADMISSIONS] Activate error:', error);
    return res.status(500).json({ error: 'Failed to activate care' });
  }
});

/**
 * POST /admissions/:id/discharge — Physiatrist only
 */
admissionRoutes.post(
  '/:id/discharge',
  requirePhysiatrist(),
  validate(dischargeSchema),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { dischargeReason } = req.body;

      const { rows } = await req.db!.query(
        `UPDATE admissions SET status = 'discharged', discharged_at = NOW(),
         discharged_by = $1, discharge_reason = $2, updated_at = NOW()
         WHERE admission_id = $3 AND status IN ('intake','admitted','active_care')
         RETURNING patient_id, room_id`,
        [req.user!.userId, dischargeReason, id]
      );

      if (rows.length === 0) return res.status(404).json({ error: 'Admission not found or already discharged' });

      if (rows[0].room_id) {
        await req.db!.query(`UPDATE rooms SET status = 'available', updated_at = NOW() WHERE room_id = $1`, [rows[0].room_id]);
      }
      await req.db!.query(
        `UPDATE alerts SET status = 'expired', updated_at = NOW() WHERE admission_id = $1 AND status IN ('active','acknowledged')`, [id]);
      await req.db!.query(
        `UPDATE tasks SET status = 'expired', updated_at = NOW() WHERE admission_id = $1 AND status IN ('pending','in_progress')`, [id]);

      await writeAuditLog(req, { action: AuditAction.ADMISSION_DISCHARGED, resourceType: 'admission', resourceId: id, patientId: rows[0].patient_id });
      return res.json({ status: 'discharged' });
    } catch (error) {
      console.error('[ADMISSIONS] Discharge error:', error);
      return res.status(500).json({ error: 'Failed to discharge' });
    }
  }
);
