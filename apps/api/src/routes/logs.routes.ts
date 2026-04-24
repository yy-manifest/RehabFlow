/**
 * Clinical Log Routes — All 8 bedside log types
 * All inputs validated via Zod schemas. <200ms target.
 */
import { Router, Request, Response } from 'express';
import { requireBedsideLogAccess } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import {
  AuditAction,
  catheterizationSchema, bowelRoutineSchema, vitalSignsSchema, adlCareSchema,
  paginationSchema,
} from '@rehabflow/shared';
import { checkCatheterAlerts, checkVitalSignAlerts } from '../domain/care-engine';
import { tier2LogRoutes } from './tier2-logs.routes';

export const logRoutes = Router();

// Mount Tier 2 log routes (incontinence, fluid, nutrition)
logRoutes.use('/', tier2LogRoutes);

// All Tier 1 log routes require bedside access
logRoutes.use(requireBedsideLogAccess());

/**
 * POST /logs/catheterization
 */
logRoutes.post('/catheterization', validate(catheterizationSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, volumeMl, catheterType, residualVolumeMl, appearance, odor, symptomsNoted, occurredAt, notes } = req.body;

    const { rows } = await req.db!.query(
      `INSERT INTO catheterization_logs (
        tenant_id, patient_id, admission_id, logged_by,
        volume_ml, catheter_type, residual_volume_ml, appearance, odor, symptoms_noted, occurred_at, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING log_id, occurred_at`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId, volumeMl,
       catheterType, residualVolumeMl || null, appearance || null, odor || null,
       symptomsNoted, occurredAt || new Date(), notes || null]
    );

    const alerts = checkCatheterAlerts({ volume_ml: volumeMl, residual_volume_ml: residualVolumeMl, appearance, odor, symptoms_noted: symptomsNoted });

    await writeAuditLog(req, {
      action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'catheterization_log',
      resourceId: rows[0].log_id, patientId,
      details: { logType: 'catheterization', alertsTriggered: alerts.length },
    });

    return res.status(201).json({ logId: rows[0].log_id, occurredAt: rows[0].occurred_at, alerts: alerts.length > 0 ? alerts : undefined });
  } catch (error) {
    console.error('[LOGS] Catheterization error:', error);
    return res.status(500).json({ error: 'Failed to log catheterization' });
  }
});

/**
 * POST /logs/bowel-routine
 */
logRoutes.post('/bowel-routine', validate(bowelRoutineSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, bristolScale, method, result, assistance, durationMinutes, complications, occurredAt, notes } = req.body;

    const { rows } = await req.db!.query(
      `INSERT INTO bowel_routine_logs (
        tenant_id, patient_id, admission_id, logged_by,
        bristol_scale, method, result, assistance, duration_minutes, complications, occurred_at, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING log_id`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId,
       bristolScale || null, method, result, assistance, durationMinutes || null,
       complications || null, occurredAt || new Date(), notes || null]
    );

    await writeAuditLog(req, { action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'bowel_routine_log', resourceId: rows[0].log_id, patientId });
    return res.status(201).json({ logId: rows[0].log_id });
  } catch (error) {
    console.error('[LOGS] Bowel routine error:', error);
    return res.status(500).json({ error: 'Failed to log bowel routine' });
  }
});

/**
 * POST /logs/vital-signs
 */
logRoutes.post('/vital-signs', validate(vitalSignsSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, bpSystolic, bpDiastolic, heartRate, temperatureC, spo2, respiratoryRate, painScore, measurementPosition, occurredAt, notes } = req.body;

    const { rows: profiles } = await req.db!.query(
      `SELECT injury_level, autonomic_dysreflexia_risk FROM patient_clinical_profiles WHERE patient_id = $1`, [patientId]);

    const vitalAlerts = profiles[0] ? checkVitalSignAlerts(
      { bp_systolic: bpSystolic, bp_diastolic: bpDiastolic, heart_rate: heartRate, spo2, temperature_c: temperatureC },
      { injury_level: profiles[0].injury_level, autonomic_dysreflexia_risk: profiles[0].autonomic_dysreflexia_risk }
    ) : [];
    const hasAbnormal = vitalAlerts.length > 0;

    const { rows } = await req.db!.query(
      `INSERT INTO vital_signs_logs (
        tenant_id, patient_id, admission_id, logged_by,
        bp_systolic, bp_diastolic, heart_rate, temperature_c, spo2, respiratory_rate,
        pain_score, measurement_position, has_abnormal_values, abnormal_details, occurred_at, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING log_id`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId,
       bpSystolic || null, bpDiastolic || null, heartRate || null, temperatureC || null,
       spo2 || null, respiratoryRate || null, painScore || null, measurementPosition || null,
       hasAbnormal, JSON.stringify(vitalAlerts), occurredAt || new Date(), notes || null]
    );

    await writeAuditLog(req, {
      action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'vital_signs_log',
      resourceId: rows[0].log_id, patientId,
      details: { logType: 'vital_signs', hasAbnormal, alertCount: vitalAlerts.length },
    });

    return res.status(201).json({ logId: rows[0].log_id, hasAbnormalValues: hasAbnormal, alerts: hasAbnormal ? vitalAlerts : undefined });
  } catch (error) {
    console.error('[LOGS] Vital signs error:', error);
    return res.status(500).json({ error: 'Failed to log vital signs' });
  }
});

/**
 * POST /logs/adl-care
 */
logRoutes.post('/adl-care', validate(adlCareSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, careSubtype, assistance, skinStatus, positionChange, durationMinutes, occurredAt, notes } = req.body;

    const { rows } = await req.db!.query(
      `INSERT INTO adl_care_logs (
        tenant_id, patient_id, admission_id, logged_by,
        care_subtype, assistance, skin_status, position_change, duration_minutes, occurred_at, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING log_id`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId,
       careSubtype, assistance, skinStatus || null, positionChange || null,
       durationMinutes || null, occurredAt || new Date(), notes || null]
    );

    await writeAuditLog(req, { action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'adl_care_log', resourceId: rows[0].log_id, patientId, details: { logType: 'adl_care', subtype: careSubtype } });
    return res.status(201).json({ logId: rows[0].log_id });
  } catch (error) {
    console.error('[LOGS] ADL care error:', error);
    return res.status(500).json({ error: 'Failed to log ADL care' });
  }
});

/**
 * GET /logs/patient/:patientId/timeline
 */
logRoutes.get('/patient/:patientId/timeline', validate(paginationSchema, 'query'), async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const { page, limit } = (req as any).validatedQuery || { page: 1, limit: 50 };
    const { admissionId } = req.query;
    const offset = (page - 1) * limit;
    const admWhere = admissionId ? 'AND admission_id = $3' : '';
    const params: unknown[] = [patientId, limit];
    if (admissionId) params.push(admissionId);

    const timelineQuery = `
      WITH timeline AS (
        SELECT log_id as event_id, 'catheterization' as event_type, occurred_at, 'log' as category,
               json_build_object('volume_ml', volume_ml, 'catheter_type', catheter_type) as data
        FROM catheterization_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'bowel_routine', occurred_at, 'log',
               json_build_object('bristol_scale', bristol_scale, 'result', result)
        FROM bowel_routine_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'vital_signs', occurred_at, 'vitals',
               json_build_object('bp_systolic', bp_systolic, 'bp_diastolic', bp_diastolic, 'heart_rate', heart_rate, 'spo2', spo2, 'has_abnormal_values', has_abnormal_values)
        FROM vital_signs_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'adl_care', occurred_at, 'log',
               json_build_object('care_subtype', care_subtype, 'assistance', assistance::text)
        FROM adl_care_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'incontinence', occurred_at, 'log',
               json_build_object('incontinence_type', incontinence_type, 'severity', severity)
        FROM incontinence_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'fluid_intake', occurred_at, 'log',
               json_build_object('fluid_type', fluid_type, 'volume_ml', volume_ml)
        FROM fluid_intake_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT log_id, 'nutrition', occurred_at, 'log',
               json_build_object('meal_slot', meal_slot, 'percentage_consumed', percentage_consumed)
        FROM nutrition_logs WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT admin_id, 'medication', administered_at, 'medication',
               json_build_object('status', status::text, 'medication_id', medication_id)
        FROM medication_administrations WHERE patient_id = $1 AND NOT is_voided ${admWhere}
        UNION ALL
        SELECT alert_id, alert_type::text, created_at, 'alert',
               json_build_object('priority', priority::text, 'status', status::text, 'title', title)
        FROM alerts WHERE patient_id = $1 ${admWhere}
      )
      SELECT * FROM timeline ORDER BY occurred_at DESC LIMIT $2 OFFSET ${offset}
    `;

    const { rows } = await req.db!.query(timelineQuery, params);

    await writeAuditLog(req, { action: AuditAction.PHI_ACCESSED, resourceType: 'patient_timeline', patientId, details: { eventCount: rows.length } });
    return res.json({ timeline: rows, page, limit });
  } catch (error) {
    console.error('[LOGS] Timeline error:', error);
    return res.status(500).json({ error: 'Failed to fetch timeline' });
  }
});
