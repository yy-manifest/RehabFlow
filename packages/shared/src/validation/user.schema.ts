/**
 * User Validation Schemas
 *
 * User creation, role assignment.
 * 6 immutable roles — validated at schema level.
 */
import { z } from 'zod';
import { passwordSchema } from './auth.schema';

export const clinicalRoleSchema = z.enum([
  'Admin', 'Physiatrist', 'Physiotherapist',
  'Nurse', 'Nurse Supervisor', 'Reception',
]);

export const createUserSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
  password: passwordSchema,
  firstName: z.string().min(1, 'Required').max(100),
  lastName: z.string().min(1, 'Required').max(100),
  phone: z.string().max(30).optional(),
  role: clinicalRoleSchema,
});

export const updateUserSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().max(30).optional(),
  isActive: z.boolean().optional(),
});

export const roleAssignmentSchema = z.object({
  userId: z.string().uuid(),
  role: clinicalRoleSchema,
  assignmentReason: z.string().max(500).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type RoleAssignmentInput = z.infer<typeof roleAssignmentSchema>;
