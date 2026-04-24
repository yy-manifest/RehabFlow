/**
 * Tenant lifecycle states.
 * State machine: provisioning → active ↔ suspended → deactivated
 */
export enum TenantStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DEACTIVATED = 'deactivated',
}

export enum FacilityType {
  ACUTE = 'Acute',
  SUB_ACUTE = 'Sub-Acute',
  LONG_TERM = 'Long-term',
}
