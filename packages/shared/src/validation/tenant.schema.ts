/**
 * Tenant Validation Schemas
 *
 * Registration, settings, subdomain rules.
 * Subdomain: 3-63 chars, lowercase alphanumeric + hyphens.
 */
import { z } from 'zod';
import { passwordSchema } from './auth.schema';

/** Subdomain validation per System Context §2.1 */
export const subdomainSchema = z.string()
  .min(3, 'Minimum 3 characters')
  .max(63, 'Maximum 63 characters')
  .regex(
    /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/,
    'Lowercase letters, numbers, and hyphens only. Must start and end with a letter or number.'
  );

export const tenantRegistrationSchema = z.object({
  centerName: z.string().min(2).max(200),
  subdomain: subdomainSchema,
  location: z.string().min(2).max(500),
  facilityType: z.enum(['Acute', 'Sub-Acute', 'Long-term']),
  timezone: z.string().min(1, 'Timezone required'),
  phone: z.string().min(5).max(30),
  numberOfBeds: z.number().int().min(5).max(200),
  expectedStaffCount: z.number().int().min(5),
  adminFirstName: z.string().min(1).max(100),
  adminLastName: z.string().min(1).max(100),
  adminEmail: z.string().email().max(255).toLowerCase(),
  adminPassword: passwordSchema,
});

export const tenantSettingsSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  timezone: z.string().optional(),
  phone: z.string().min(5).max(30).optional(),
  maxBeds: z.number().int().min(5).max(200).optional(),
  maxUsers: z.number().int().min(5).optional(),
  settings: z.record(z.unknown()).optional(),
});

export type TenantRegistrationInput = z.infer<typeof tenantRegistrationSchema>;
export type TenantSettingsInput = z.infer<typeof tenantSettingsSchema>;
