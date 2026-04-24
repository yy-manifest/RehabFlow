/**
 * Tier 2 Log Routes — Incontinence, Fluid Intake, Nutrition
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireBedsideLogAccess } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { AuditAction, incontinenceSchema, fluidIntakeSchema, nutritionSchema } from '@rehabflow/shared';
import { checkIncontinenceAlerts, checkFluidIntakeAlerts, checkNutritionAlerts } from '../domain/tier2-log-alerts';

export const tier2LogRoutes = Router();
tier2LogRoutes.use(requireBedsideLogAccess());

// ============================================================
// INCONTINENCE
// ============================================================

tier2LogRoutes.post('/incontinence', validate(incontinenceSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, incontinenceType, severity, containment, occurredAt, notes } = req.body;

    const { rows: recentCounts } = await req.db!.query(
      `SELECT COUNT(*) as count FROM incontinence_logs WHERE patient_id = $1 AND NOT is_voided AND occurred_at > NOW() - INTERVAL '24 hours'`,
      [patientId]
    );
    const recentCount24h = parseInt(recentCounts[0].count);

    const { rows } = await req.db!.query(
      `INSERT INTO incontinence_logs (tenant_id, patient_id, admission_id, logged_by, incontinence_type, severity, containment, occurred_at, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING log_id, occurred_at`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId, incontinenceType, severity, containment || null, occurredAt || new Date(), notes || null]
    );

    const alerts = checkIncontinenceAlerts({ incontinenceType, severity }, recentCount24h);
    for (const alert of alerts) {
      await req.db!.query(
        `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, subcategory, title, description, source_log_type, source_log_id)
         VALUES ($1,$2,$3,$4::alert_type,$5::alert_priority,'active',$6,$7,$8,'incontinence',$9)`,
        [req.tenant!.tenantId, patientId, admissionId, alert.alertType, alert.priority, alert.subcategory,
         `Incontinence — ${alert.subcategory.replace(/_/g,' ')}`, alert.details, rows[0].log_id]
      );
    }

    await writeAuditLog(req, { action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'incontinence_log', resourceId: rows[0].log_id, patientId, details: { logType: 'incontinence', alertsTriggered: alerts.length } });
    return res.status(201).json({ logId: rows[0].log_id, occurredAt: rows[0].occurred_at, episodeCount24h: recentCount24h + 1, alerts: alerts.length > 0 ? alerts : undefined });
  } catch (error) {
    console.error('[LOGS] Incontinence error:', error);
    return res.status(500).json({ error: 'Failed to log incontinence event' });
  }
});

tier2LogRoutes.get('/incontinence/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const { admissionId, days = '7' } = req.query;
    let query = `SELECT il.*, u.first_name as logged_by_name FROM incontinence_logs il JOIN users u ON il.logged_by = u.user_id
                 WHERE il.patient_id = $1 AND NOT il.is_voided AND il.occurred_at > NOW() - INTERVAL '${parseInt(days as string)} days'`;
    const params: unknown[] = [patientId];
    if (admissionId) { query += ` AND il.admission_id = $2`; params.push(admissionId); }
    query += ` ORDER BY il.occurred_at DESC`;
    const { rows } = await req.db!.query(query, params);
    return res.json({ logs: rows, count: rows.length });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch incontinence logs' }); }
});

// ============================================================
// FLUID INTAKE
// ============================================================

tier2LogRoutes.post('/fluid-intake', validate(fluidIntakeSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, fluidType, volumeMl, route, occurredAt, notes } = req.body;

    const { rows } = await req.db!.query(
      `INSERT INTO fluid_intake_logs (tenant_id, patient_id, admission_id, logged_by, fluid_type, volume_ml, route, occurred_at, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING log_id, occurred_at`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId, fluidType, volumeMl, route, occurredAt || new Date(), notes || null]
    );

    const { rows: totalRows } = await req.db!.query(
      `SELECT COALESCE(SUM(volume_ml),0) as total FROM fluid_intake_logs WHERE patient_id = $1 AND NOT is_voided AND occurred_at > NOW() - INTERVAL '24 hours'`,
      [patientId]
    );
    const total24h = parseInt(totalRows[0].total);
    const alerts = checkFluidIntakeAlerts(total24h, new Date().getHours());

    for (const alert of alerts) {
      const { rows: existing } = await req.db!.query(
        `SELECT alert_id FROM alerts WHERE patient_id = $1 AND subcategory = $2 AND status = 'active' AND created_at > NOW() - INTERVAL '4 hours' LIMIT 1`,
        [patientId, alert.subcategory]
      );
      if (existing.length === 0) {
        await req.db!.query(
          `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, subcategory, title, description, source_log_type, source_log_id)
           VALUES ($1,$2,$3,$4::alert_type,$5::alert_priority,'active',$6,$7,$8,'fluid_intake',$9)`,
          [req.tenant!.tenantId, patientId, admissionId, alert.alertType, alert.priority, alert.subcategory,
           `Fluid intake — ${alert.subcategory.replace(/_/g,' ')}`, alert.details, rows[0].log_id]
        );
      }
    }

    await writeAuditLog(req, { action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'fluid_intake_log', resourceId: rows[0].log_id, patientId, details: { logType: 'fluid_intake', total24h } });
    return res.status(201).json({ logId: rows[0].log_id, occurredAt: rows[0].occurred_at, total24hMl: total24h, alerts: alerts.length > 0 ? alerts : undefined });
  } catch (error) {
    console.error('[LOGS] Fluid intake error:', error);
    return res.status(500).json({ error: 'Failed to log fluid intake' });
  }
});

tier2LogRoutes.get('/fluid-intake/patient/:patientId/summary', async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const targetDate = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const { rows } = await req.db!.query(
      `SELECT COALESCE(SUM(volume_ml),0) as total_ml, COUNT(*) as entries,
              COALESCE(SUM(CASE WHEN route='oral' THEN volume_ml ELSE 0 END),0) as oral_ml,
              COALESCE(SUM(CASE WHEN route='iv' THEN volume_ml ELSE 0 END),0) as iv_ml,
              COALESCE(SUM(CASE WHEN route='tube' THEN volume_ml ELSE 0 END),0) as tube_ml
       FROM fluid_intake_logs WHERE patient_id = $1 AND NOT is_voided AND occurred_at::date = $2::date`,
      [patientId, targetDate]
    );
    return res.json({
      date: targetDate, totalMl: parseInt(rows[0].total_ml), entries: parseInt(rows[0].entries),
      oralMl: parseInt(rows[0].oral_ml), ivMl: parseInt(rows[0].iv_ml), tubeMl: parseInt(rows[0].tube_ml),
      targetMl: 2000, percentOfTarget: Math.round((parseInt(rows[0].total_ml) / 2000) * 100),
    });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch fluid summary' }); }
});

// ============================================================
// NUTRITION
// ============================================================

tier2LogRoutes.post('/nutrition', validate(nutritionSchema), async (req: Request, res: Response) => {
  try {
    const { patientId, admissionId, mealSlot, percentageConsumed, route, supplements, dietaryNotes, occurredAt, notes } = req.body;

    const { rows } = await req.db!.query(
      `INSERT INTO nutrition_logs (tenant_id, patient_id, admission_id, logged_by, meal_slot, percentage_consumed, route, supplements, dietary_notes, occurred_at, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING log_id, occurred_at`,
      [req.tenant!.tenantId, patientId, admissionId, req.user!.userId, mealSlot, percentageConsumed, route, supplements || null, dietaryNotes || null, occurredAt || new Date(), notes || null]
    );

    const { rows: recentMeals } = await req.db!.query(
      `SELECT percentage_consumed as percentage, meal_slot FROM nutrition_logs
       WHERE patient_id = $1 AND NOT is_voided AND occurred_at > NOW() - INTERVAL '48 hours' AND meal_slot IN ('breakfast','lunch','dinner')
       ORDER BY occurred_at DESC LIMIT 5`, [patientId]
    );

    const alerts = checkNutritionAlerts(percentageConsumed, mealSlot, recentMeals.map((m: any) => ({ percentage: m.percentage, mealSlot: m.meal_slot })));
    for (const alert of alerts) {
      await req.db!.query(
        `INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, subcategory, title, description, source_log_type, source_log_id)
         VALUES ($1,$2,$3,$4::alert_type,$5::alert_priority,'active',$6,$7,$8,'nutrition',$9)`,
        [req.tenant!.tenantId, patientId, admissionId, alert.alertType, alert.priority, alert.subcategory,
         `Nutrition — ${alert.subcategory.replace(/_/g,' ')}`, alert.details, rows[0].log_id]
      );
    }

    await writeAuditLog(req, { action: AuditAction.CLINICAL_LOG_CREATED, resourceType: 'nutrition_log', resourceId: rows[0].log_id, patientId, details: { logType: 'nutrition', mealSlot, percentageConsumed, alertsTriggered: alerts.length } });
    return res.status(201).json({ logId: rows[0].log_id, occurredAt: rows[0].occurred_at, alerts: alerts.length > 0 ? alerts : undefined });
  } catch (error) {
    console.error('[LOGS] Nutrition error:', error);
    return res.status(500).json({ error: 'Failed to log nutrition' });
  }
});

tier2LogRoutes.get('/nutrition/patient/:patientId/daily', async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const targetDate = (req.query.date as string) || new Date().toISOString().split('T')[0];
    const { rows } = await req.db!.query(
      `SELECT meal_slot, percentage_consumed, route, supplements, occurred_at FROM nutrition_logs
       WHERE patient_id = $1 AND NOT is_voided AND occurred_at::date = $2::date ORDER BY occurred_at ASC`,
      [patientId, targetDate]
    );
    const mainMeals = rows.filter((r: any) => ['breakfast','lunch','dinner'].includes(r.meal_slot));
    const avgIntake = mainMeals.length > 0 ? Math.round(mainMeals.reduce((s: number, m: any) => s + m.percentage_consumed, 0) / mainMeals.length) : null;
    return res.json({
      date: targetDate, meals: rows, mealCount: rows.length, mainMealCount: mainMeals.length,
      averageMainMealIntake: avgIntake,
      adequacy: avgIntake !== null ? (avgIntake >= 75 ? 'adequate' : avgIntake >= 50 ? 'fair' : 'poor') : 'no_data',
    });
  } catch (error) { return res.status(500).json({ error: 'Failed to fetch nutrition summary' }); }
});
