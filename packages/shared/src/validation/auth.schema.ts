/**
 * Auth Validation Schemas
 *
 * Login, MFA, password, session management.
 * Password: min 12 chars, complexity enforced.
 * TOTP: exactly 6 digits.
 */
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Valid email required').max(255).toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const passwordSchema = z.string()
  .min(12, 'Minimum 12 characters')
  .max(128, 'Maximum 128 characters')
  .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Must contain at least one special character');

export const mfaSetupSchema = z.object({
  userId: z.string().uuid('Valid user ID required'),
});

export const mfaVerifySchema = z.object({
  preMfaToken: z.string().optional(),
  totpCode: z.string()
    .length(6, 'Code must be exactly 6 digits')
    .regex(/^\d{6}$/, 'Code must be 6 digits'),
  isSetup: z.boolean().optional(),
  userId: z.string().uuid().optional(),
}).refine(
  (data) => data.preMfaToken || (data.isSetup && data.userId),
  { message: 'Either preMfaToken or (isSetup + userId) is required' }
);

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
  confirmPassword: z.string(),
}).refine(
  (data) => data.newPassword === data.confirmPassword,
  { message: 'Passwords do not match', path: ['confirmPassword'] }
);

export type LoginInput = z.infer<typeof loginSchema>;
export type MfaSetupInput = z.infer<typeof mfaSetupSchema>;
export type MfaVerifyInput = z.infer<typeof mfaVerifySchema>;
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
