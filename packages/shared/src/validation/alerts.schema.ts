/**
 * Alert, Task, and Notification Validation Schemas
 */
import { z } from 'zod';

export const alertListQuerySchema = z.object({
  status: z.enum(['active', 'acknowledged', 'resolved', 'escalated', 'dismissed', 'expired']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  patientId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const acknowledgeAlertSchema = z.object({
  // No body needed — user context from auth
});

export const resolveAlertSchema = z.object({
  resolutionNotes: z.string().max(2000).optional(),
});

export const dismissAlertSchema = z.object({
  dismissReason: z.string().min(1, 'Dismiss reason required').max(1000),
});

export const createTaskSchema = z.object({
  patientId: z.string().uuid().optional(),
  admissionId: z.string().uuid().optional(),
  alertId: z.string().uuid().optional(),
  taskType: z.enum([
    'perform_care', 'review_abnormality', 'approve_program',
    'acknowledge_alert', 'document_missed_care', 'review_break_glass',
  ]),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  assignedToUser: z.string().uuid().optional(),
  assignedToRole: z.enum([
    'Admin', 'Physiatrist', 'Physiotherapist',
    'Nurse', 'Nurse Supervisor', 'Reception',
  ]).optional(),
  dueAt: z.string().datetime().optional(),
});

export const completeTaskSchema = z.object({
  completionNotes: z.string().max(2000).optional(),
});

export const reassignTaskSchema = z.object({
  assignToUser: z.string().uuid().optional(),
  assignToRole: z.enum([
    'Admin', 'Physiatrist', 'Physiotherapist',
    'Nurse', 'Nurse Supervisor', 'Reception',
  ]).optional(),
  reason: z.string().max(500).optional(),
}).refine(
  (data) => data.assignToUser || data.assignToRole,
  { message: 'Either assignToUser or assignToRole is required' }
);

export type AlertListQuery = z.infer<typeof alertListQuerySchema>;
export type ResolveAlertInput = z.infer<typeof resolveAlertSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
