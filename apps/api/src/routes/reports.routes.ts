/**
 * Report Routes — Patient reports and center analytics
 * All inputs validated via Zod schemas.
 * Every report view/export is a PHI access event.
 */
import { Router, Request, Response } from 'express';
import { requireClinicalRole, requireRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import {
  ClinicalRole, AuditAction,
  reportRequestSchema, reportExportSchema, centerAnalyticsQuerySchema,
} from '@rehabflow/shared';
import { assembleReport, ReportRequest } from '../domain/report-assembler';
import { renderReportHtml } from '../domain/report-renderer';

export const reportRoutes = Router();

// ============================================================
// Date range helper
// ============================================================

function calculateDateRange(
  type: string, startDate?: string, endDate?: string
): { start: string; end: string } {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  switch (type) {
    case 'daily':
      return { start: startDate || todayStr, end: endDate || startDate || todayStr };
    case 'weekly': {
      const d = new Date(today); d.setDate(d.getDate() - 6);
      return { start: startDate || d.toISOString().split('T')[0], end: endDate || todayStr };
    }
    case 'monthly': {
      const d = new Date(today); d.setDate(d.getDate() - 29);
      return { start: startDate || d.toISOString().split('T')[0], end: endDate || todayStr };
    }
    case 'custom_range':
      if (!startDate || !endDate) throw new Error('startDate and endDate required for custom_range');
      return { start: startDate, end: endDate };
    case 'full_stay':
      return { start: startDate || '2020-01-01', end: endDate || todayStr };
    default:
      return { start: startDate || todayStr, end: endDate || todayStr };
  }
}

/**
 * GET /reports/patient/:id — JSON report
 */
reportRoutes.get(
  '/patient/:id',
  requireClinicalRole(),
  validate(reportRequestSchema, 'query'),
  async (req: Request, res: Response) => {
    try {
      const { id: patientId } = req.params;
      const validated = (req as any).validatedQuery;
      const { type = 'daily', startDate, endDate, admissionId } = validated;
      const { start, end } = calculateDateRange(type, startDate, endDate);

      const reportReq: ReportRequest = {
        patientId,
        admissionId,
        reportType: type,
        startDate: start,
        endDate: end,
        generatedBy: req.user!.userId,
        tenantId: req.tenant!.tenantId,
        tenantTimezone: req.tenant!.timezone,
      };

      const reportData = await assembleReport(req.db!, reportReq);

      await writeAuditLog(req, {
        action: AuditAction.REPORT_GENERATED,
        resourceType: 'patient_report',
        patientId,
        details: { reportType: type, startDate: start, endDate: end, reportId: reportData.meta.reportId },
      });

      return res.json(reportData);
    } catch (error: any) {
      console.error('[REPORTS] Patient report error:', error);
      return res.status(500).json({ error: error.message || 'Failed to generate report' });
    }
  }
);

/**
 * GET /reports/patient/:id/html — Printable HTML report
 */
reportRoutes.get(
  '/patient/:id/html',
  requireClinicalRole(),
  validate(reportRequestSchema, 'query'),
  async (req: Request, res: Response) => {
    try {
      const { id: patientId } = req.params;
      const validated = (req as any).validatedQuery;
      const { type = 'daily', startDate, endDate, admissionId } = validated;
      const { start, end } = calculateDateRange(type, startDate, endDate);

      const reportReq: ReportRequest = {
        patientId,
        admissionId,
        reportType: type,
        startDate: start,
        endDate: end,
        generatedBy: req.user!.userId,
        tenantId: req.tenant!.tenantId,
        tenantTimezone: req.tenant!.timezone,
      };

      const reportData = await assembleReport(req.db!, reportReq);
      const html = renderReportHtml(reportData);

      await writeAuditLog(req, {
        action: AuditAction.REPORT_GENERATED,
        resourceType: 'patient_report_html',
        patientId,
        details: { reportType: type, format: 'html', reportId: reportData.meta.reportId },
      });

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    } catch (error: any) {
      console.error('[REPORTS] HTML report error:', error);
      return res.status(500).json({ error: 'Failed to generate HTML report' });
    }
  }
);

/**
 * POST /reports/patient/:id/export — Record export as PHI event
 */
reportRoutes.post(
  '/patient/:id/export',
  requireClinicalRole(),
  validate(reportExportSchema),
  async (req: Request, res: Response) => {
    try {
      const { id: patientId } = req.params;
      const { reportId } = req.body;

      if (reportId) {
        await req.db!.query(
          `UPDATE patient_report_runs SET was_exported = true, exported_at = NOW()
           WHERE report_id = $1 OR (patient_id = $2 AND content_hash = $1)`,
          [reportId, patientId]
        );
      }

      await writeAuditLog(req, {
        action: AuditAction.PHI_EXPORTED,
        resourceType: 'patient_report',
        patientId,
        details: { exportedReportId: reportId, format: req.body.format || 'print' },
      });

      return res.json({ exported: true });
    } catch (error) {
      return res.status(500).json({ error: 'Failed to record export' });
    }
  }
);

/**
 * GET /reports/center — Center analytics dashboard data
 */
reportRoutes.get(
  '/center',
  requireRole(ClinicalRole.ADMIN, ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR),
  validate(centerAnalyticsQuerySchema, 'query'),
  async (req: Request, res: Response) => {
    try {
      const { days } = (req as any).validatedQuery;

      const { rows: patientCount } = await req.db!.query(
        `SELECT COUNT(*) as count FROM admissions WHERE status = 'active_care'`);

      const { rows: alertStats } = await req.db!.query(
        `SELECT priority, COUNT(*) as count FROM alerts WHERE status = 'active' GROUP BY priority`);

      const { rows: occupancy } = await req.db!.query(
        `SELECT status, COUNT(*) as count FROM rooms GROUP BY status`);

      const { rows: logCounts } = await req.db!.query(
        `SELECT 'catheterization' as log_type, COUNT(*) as count
         FROM catheterization_logs WHERE NOT is_voided AND occurred_at > NOW() - make_interval(days => $1)
         UNION ALL
         SELECT 'bowel_routine', COUNT(*) FROM bowel_routine_logs WHERE NOT is_voided AND occurred_at > NOW() - make_interval(days => $1)
         UNION ALL
         SELECT 'vital_signs', COUNT(*) FROM vital_signs_logs WHERE NOT is_voided AND occurred_at > NOW() - make_interval(days => $1)
         UNION ALL
         SELECT 'adl_care', COUNT(*) FROM adl_care_logs WHERE NOT is_voided AND occurred_at > NOW() - make_interval(days => $1)`,
        [days]
      );

      const { rows: sessionStats } = await req.db!.query(
        `SELECT COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'completed') as completed,
                COUNT(*) FILTER (WHERE status = 'missed') as missed
         FROM program_sessions WHERE scheduled_start > NOW() - make_interval(days => $1)`, [days]);

      const { rows: medStats } = await req.db!.query(
        `SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = 'given') as given
         FROM medication_administrations WHERE NOT is_voided AND administered_at > NOW() - make_interval(days => $1)`, [days]);

      const { rows: alertTrend } = await req.db!.query(
        `SELECT created_at::date as date, COUNT(*) as count FROM alerts
         WHERE created_at > NOW() - make_interval(days => $1)
         GROUP BY created_at::date ORDER BY date`, [days]);

      const medTotal = parseInt(medStats[0]?.total || '0');
      const medGiven = parseInt(medStats[0]?.given || '0');

      return res.json({
        period: `${days} days`,
        activePatients: parseInt(patientCount[0]?.count || '0'),
        activeAlerts: alertStats.map((r: any) => ({ priority: r.priority, count: parseInt(r.count) })),
        roomOccupancy: occupancy.map((r: any) => ({ status: r.status, count: parseInt(r.count) })),
        loggingVolume: logCounts.map((r: any) => ({ type: r.log_type, count: parseInt(r.count) })),
        sessions: {
          total: parseInt(sessionStats[0]?.total || '0'),
          completed: parseInt(sessionStats[0]?.completed || '0'),
          missed: parseInt(sessionStats[0]?.missed || '0'),
        },
        medicationAdherence: {
          total: medTotal, given: medGiven,
          rate: medTotal > 0 ? Math.round((medGiven / medTotal) * 100) : null,
        },
        alertTrend: alertTrend.map((r: any) => ({ date: r.date, count: parseInt(r.count) })),
      });
    } catch (error) {
      console.error('[REPORTS] Center analytics error:', error);
      return res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  }
);
