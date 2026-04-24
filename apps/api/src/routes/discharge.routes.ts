/**
 * Discharge Routes — Pre-check, execute, summary
 * All inputs validated via Zod schemas.
 * Only Physiatrist can authorize discharge.
 */
import { Router, Request, Response } from 'express';
import { requirePhysiatrist, requireClinicalRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import { AuditAction, dischargeSchema, uuidParamSchema } from '@rehabflow/shared';
import {
  runPreDischargeChecks,
  executeDischarge,
  assembleDischargeSummary,
} from '../domain/discharge-engine';

export const dischargeRoutes = Router();

/**
 * GET /discharge/:admissionId/pre-check
 */
dischargeRoutes.get(
  '/:admissionId/pre-check',
  requireClinicalRole(),
  async (req: Request, res: Response) => {
    try {
      const { admissionId } = req.params;
      const report = await runPreDischargeChecks(req.db!, admissionId);

      await writeAuditLog(req, {
        action: AuditAction.PHI_ACCESSED,
        resourceType: 'discharge_precheck',
        resourceId: admissionId,
        patientId: report.patientId,
        details: { blockers: report.blockers, warnings: report.warnings, canDischarge: report.canDischarge },
      });

      return res.json(report);
    } catch (error: any) {
      console.error('[DISCHARGE] Pre-check error:', error);
      return res.status(error.message === 'Admission not found' ? 404 : 500).json({
        error: error.message || 'Pre-discharge check failed',
      });
    }
  }
);

/**
 * POST /discharge/:admissionId/execute — PHYSIATRIST ONLY
 */
dischargeRoutes.post(
  '/:admissionId/execute',
  requirePhysiatrist(),
  validate(dischargeSchema),
  async (req: Request, res: Response) => {
    try {
      const { admissionId } = req.params;
      const { dischargeReason, dischargeNotes, dischargeDestination, followUpInstructions, confirmWarnings } = req.body;

      // Run pre-check
      const preCheck = await runPreDischargeChecks(req.db!, admissionId);

      if (!preCheck.canDischarge) {
        return res.status(409).json({
          error: 'DISCHARGE_BLOCKED',
          message: 'Discharge is blocked. Resolve blockers first.',
          blockers: preCheck.checks.filter((c) => c.status === 'block'),
        });
      }

      if (preCheck.warnings > 0 && !confirmWarnings) {
        return res.status(422).json({
          error: 'WARNINGS_UNCONFIRMED',
          message: `${preCheck.warnings} warning(s) require acknowledgment`,
          warnings: preCheck.checks.filter((c) => c.status === 'warn'),
          requiresConfirmation: true,
        });
      }

      const result = await executeDischarge(req.db!, {
        admissionId,
        dischargeReason,
        dischargeNotes,
        dischargeDestination,
        followUpInstructions,
        dischargedBy: req.user!.userId,
        tenantId: req.tenant!.tenantId,
      });

      if (!result.success) return res.status(400).json({ error: result.error });

      return res.json({ status: 'discharged', message: 'Patient discharged successfully', summary: result.summary });
    } catch (error) {
      console.error('[DISCHARGE] Execute error:', error);
      return res.status(500).json({ error: 'Discharge failed' });
    }
  }
);

/**
 * GET /discharge/:admissionId/summary
 */
dischargeRoutes.get(
  '/:admissionId/summary',
  requireClinicalRole(),
  async (req: Request, res: Response) => {
    try {
      const { admissionId } = req.params;
      const summary = await assembleDischargeSummary(req.db!, admissionId);

      await writeAuditLog(req, {
        action: AuditAction.REPORT_GENERATED,
        resourceType: 'discharge_summary',
        resourceId: admissionId,
        details: { reportType: 'discharge_summary' },
      });

      return res.json(summary);
    } catch (error: any) {
      console.error('[DISCHARGE] Summary error:', error);
      return res.status(error.message === 'Admission not found' ? 404 : 500).json({
        error: error.message || 'Failed to generate discharge summary',
      });
    }
  }
);
