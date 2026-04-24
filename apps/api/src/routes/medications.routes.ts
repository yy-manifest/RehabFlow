/**
 * Medication Routes — Plans, due instances, administration
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireRole, requireClinicalRole, requirePhysiatrist } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { ClinicalRole, AuditAction, createMedicationSchema, medicationAdministrationSchema } from '@rehabflow/shared';

export const medicationRoutes = Router();

medicationRoutes.get('/due', requireClinicalRole(), async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `SELECT mdi.*, m.medication_name, m.dose, m.route,
              p.first_name, p.last_name, r.room_name
       FROM medication_due_instances mdi
       JOIN medications m ON mdi.medication_id = m.medication_id
       JOIN patients p ON mdi.patient_id = p.patient_id
       LEFT JOIN admissions a ON m.admission_id = a.admission_id
       LEFT JOIN rooms r ON a.room_id = r.room_id
       WHERE mdi.status IN ('pending','overdue') AND mdi.due_at <= NOW() + INTERVAL '1 hour'
       ORDER BY mdi.due_at ASC`
    );
    return res.json({ dueMedications: rows });
  } catch (error) {
    console.error('[MEDICATIONS] Due list error:', error);
    return res.status(500).json({ error: 'Failed to fetch due medications' });
  }
});

medicationRoutes.post(
  '/',
  requirePhysiatrist(),
  validate(createMedicationSchema),
  async (req: Request, res: Response) => {
    try {
      const { patientId, admissionId, medicationName, genericName, dose, route, frequencyType, schedulePattern, prnIndication, notes } = req.body;

      const { rows } = await req.db!.query(
        `INSERT INTO medications (tenant_id, patient_id, admission_id, medication_name, generic_name, dose, route, frequency_type, schedule_pattern, prn_indication, notes, prescribed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING medication_id`,
        [req.tenant!.tenantId, patientId, admissionId, medicationName, genericName || null, dose, route, frequencyType,
         JSON.stringify(schedulePattern || {}), prnIndication || null, notes || null, req.user!.userId]
      );

      await writeAuditLog(req, { action: AuditAction.MEDICATION_PLAN_CREATED, resourceType: 'medication', resourceId: rows[0].medication_id, patientId });
      return res.status(201).json({ medicationId: rows[0].medication_id });
    } catch (error) {
      console.error('[MEDICATIONS] Create error:', error);
      return res.status(500).json({ error: 'Failed to create medication' });
    }
  }
);

medicationRoutes.post(
  '/:id/administer',
  requireRole(ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR),
  validate(medicationAdministrationSchema),
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { patientId, admissionId, instanceId, status, doseGiven, site, exceptionReason, notes } = req.body;

      const { rows } = await req.db!.query(
        `INSERT INTO medication_administrations (tenant_id, patient_id, admission_id, medication_id, instance_id, administered_by, status, dose_given, site, exception_reason, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING admin_id`,
        [req.tenant!.tenantId, patientId, admissionId, id, instanceId || null, req.user!.userId, status, doseGiven || null, site || null, exceptionReason || null, notes || null]
      );

      await writeAuditLog(req, {
        action: status === 'given' ? AuditAction.MEDICATION_ADMINISTERED : AuditAction.MEDICATION_EXCEPTION,
        resourceType: 'medication_administration', resourceId: rows[0].admin_id, patientId,
        details: { status, medicationId: id },
      });

      return res.status(201).json({ adminId: rows[0].admin_id });
    } catch (error) {
      console.error('[MEDICATIONS] Administer error:', error);
      return res.status(500).json({ error: 'Failed to record administration' });
    }
  }
);
