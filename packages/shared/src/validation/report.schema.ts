/**
 * Report Validation Schemas
 *
 * Report generation requests, export tracking.
 * Every report is a PHI event.
 */
import { z } from 'zod';

export const reportRequestSchema = z.object({
  type: z.enum(['daily', 'weekly', 'monthly', 'custom_range', 'full_stay']).default('daily'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  admissionId: z.string().uuid().optional(),
}).refine(
  (data) => {
    if (data.type === 'custom_range' && (!data.startDate || !data.endDate)) return false;
    return true;
  },
  { message: 'startDate and endDate required for custom_range reports' }
).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.endDate) >= new Date(data.startDate);
    }
    return true;
  },
  { message: 'endDate must be on or after startDate' }
);

export const reportExportSchema = z.object({
  reportId: z.string().uuid().optional(),
  format: z.enum(['print', 'pdf', 'html']).default('print'),
});

export const centerAnalyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(7),
});

export type ReportRequestInput = z.infer<typeof reportRequestSchema>;
export type ReportExportInput = z.infer<typeof reportExportSchema>;
