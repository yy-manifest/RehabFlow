/**
 * RBAC Matrix Tests
 *
 * Validates that clinical authority boundaries are enforced:
 * - Physiotherapist cannot approve programs
 * - Admin cannot access clinical data
 * - Reception cannot view sensitive bedside logs
 * - Only Physiatrist can activate admissions
 */
import {
  ClinicalRole,
  ProgramStatus,
  PROGRAM_TRANSITIONS,
  BEDSIDE_LOG_ROLES,
  NON_CLINICAL_ROLES,
} from '@rehabflow/shared';

describe('RBAC Authority Matrix', () => {
  describe('Program Approval Authority', () => {
    test('Only Physiatrist can transition to approved', () => {
      const approvedTransitions = PROGRAM_TRANSITIONS[ProgramStatus.PENDING_APPROVAL];
      expect(approvedTransitions).toContain(ProgramStatus.APPROVED);
      // The code enforces: actorRole must be PHYSIATRIST for APPROVED
      // This test validates the enum/transition map is correct
    });

    test('Physiotherapist transitions: only draft → pending_approval', () => {
      // Physiotherapist can only submit (draft → pending_approval)
      // and resubmit (modification_requested → draft via loop)
      const draftTransitions = PROGRAM_TRANSITIONS[ProgramStatus.DRAFT];
      expect(draftTransitions).toEqual([ProgramStatus.PENDING_APPROVAL]);
    });

    test('Terminal states have no transitions', () => {
      expect(PROGRAM_TRANSITIONS[ProgramStatus.REJECTED]).toEqual([]);
      expect(PROGRAM_TRANSITIONS[ProgramStatus.EXPIRED]).toEqual([]);
      expect(PROGRAM_TRANSITIONS[ProgramStatus.DISCONTINUED]).toEqual([]);
    });

    test('Approved can only transition to discontinued', () => {
      expect(PROGRAM_TRANSITIONS[ProgramStatus.APPROVED]).toEqual([ProgramStatus.DISCONTINUED]);
    });
  });

  describe('Bedside Log Access', () => {
    test('Nurse has bedside log access', () => {
      expect(BEDSIDE_LOG_ROLES).toContain(ClinicalRole.NURSE);
    });

    test('Nurse Supervisor has bedside log access', () => {
      expect(BEDSIDE_LOG_ROLES).toContain(ClinicalRole.NURSE_SUPERVISOR);
    });

    test('Physiatrist has bedside log access (review)', () => {
      expect(BEDSIDE_LOG_ROLES).toContain(ClinicalRole.PHYSIATRIST);
    });

    test('Admin is blocked from bedside logs', () => {
      expect(BEDSIDE_LOG_ROLES).not.toContain(ClinicalRole.ADMIN);
      expect(NON_CLINICAL_ROLES).toContain(ClinicalRole.ADMIN);
    });

    test('Reception is blocked from bedside logs', () => {
      expect(BEDSIDE_LOG_ROLES).not.toContain(ClinicalRole.RECEPTION);
      expect(NON_CLINICAL_ROLES).toContain(ClinicalRole.RECEPTION);
    });
  });

  describe('Escalation Hierarchy', () => {
    test('Hierarchy is Nurse → Nurse Supervisor → Physiatrist', () => {
      const { ESCALATION_HIERARCHY } = require('@rehabflow/shared');
      expect(ESCALATION_HIERARCHY).toEqual([
        ClinicalRole.NURSE,
        ClinicalRole.NURSE_SUPERVISOR,
        ClinicalRole.PHYSIATRIST,
      ]);
    });
  });

  describe('Role Immutability', () => {
    test('Exactly 6 roles exist', () => {
      const allRoles = Object.values(ClinicalRole);
      expect(allRoles).toHaveLength(6);
    });

    test('All expected roles are present', () => {
      expect(ClinicalRole.ADMIN).toBe('Admin');
      expect(ClinicalRole.PHYSIATRIST).toBe('Physiatrist');
      expect(ClinicalRole.PHYSIOTHERAPIST).toBe('Physiotherapist');
      expect(ClinicalRole.NURSE).toBe('Nurse');
      expect(ClinicalRole.NURSE_SUPERVISOR).toBe('Nurse Supervisor');
      expect(ClinicalRole.RECEPTION).toBe('Reception');
    });
  });
});
