/**
 * Six immutable clinical roles — non-negotiable for MVP.
 * ADR-003: No custom roles. One role per user per tenant.
 * Role changes immediately invalidate active sessions.
 */
export enum ClinicalRole {
  ADMIN = 'Admin',
  PHYSIATRIST = 'Physiatrist',
  PHYSIOTHERAPIST = 'Physiotherapist',
  NURSE = 'Nurse',
  NURSE_SUPERVISOR = 'Nurse Supervisor',
  RECEPTION = 'Reception',
}

/** Roles that require MFA — all of them per System Context §2.2 */
export const MFA_REQUIRED_ROLES = Object.values(ClinicalRole);

/** Clinical roles that can access bedside logs */
export const BEDSIDE_LOG_ROLES = [
  ClinicalRole.NURSE,
  ClinicalRole.NURSE_SUPERVISOR,
  ClinicalRole.PHYSIATRIST,
  ClinicalRole.PHYSIOTHERAPIST,
] as const;

/** Roles blocked from sensitive clinical logs */
export const NON_CLINICAL_ROLES = [
  ClinicalRole.ADMIN,
  ClinicalRole.RECEPTION,
] as const;

/** Escalation hierarchy: Nurse → Nurse Supervisor → Physiatrist */
export const ESCALATION_HIERARCHY = [
  ClinicalRole.NURSE,
  ClinicalRole.NURSE_SUPERVISOR,
  ClinicalRole.PHYSIATRIST,
] as const;
