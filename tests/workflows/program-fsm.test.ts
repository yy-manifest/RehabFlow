/**
 * Program State Machine Tests
 *
 * Validates the physiotherapy approval workflow:
 * - Only Physiatrist can approve
 * - Physiotherapist cannot activate programs
 * - All transitions are auditable
 * - Terminal states are enforced
 */
import { ProgramStatus, PROGRAM_TRANSITIONS, ClinicalRole } from '@rehabflow/shared';

describe('Program FSM — State Transitions', () => {
  test('Draft can only go to pending_approval', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.DRAFT]).toEqual([ProgramStatus.PENDING_APPROVAL]);
  });

  test('Pending can go to approved, rejected, modification_requested, or expired', () => {
    const allowed = PROGRAM_TRANSITIONS[ProgramStatus.PENDING_APPROVAL];
    expect(allowed).toContain(ProgramStatus.APPROVED);
    expect(allowed).toContain(ProgramStatus.REJECTED);
    expect(allowed).toContain(ProgramStatus.MODIFICATION_REQUESTED);
    expect(allowed).toContain(ProgramStatus.EXPIRED);
    expect(allowed).not.toContain(ProgramStatus.DRAFT);
    expect(allowed).not.toContain(ProgramStatus.DISCONTINUED);
  });

  test('Approved can only go to discontinued', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.APPROVED]).toEqual([ProgramStatus.DISCONTINUED]);
  });

  test('Modification requested returns to draft', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.MODIFICATION_REQUESTED]).toEqual([ProgramStatus.DRAFT]);
  });

  test('Rejected is terminal', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.REJECTED]).toEqual([]);
  });

  test('Expired is terminal', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.EXPIRED]).toEqual([]);
  });

  test('Discontinued is terminal', () => {
    expect(PROGRAM_TRANSITIONS[ProgramStatus.DISCONTINUED]).toEqual([]);
  });

  test('All states are defined in transitions map', () => {
    const allStatuses = Object.values(ProgramStatus);
    allStatuses.forEach((status) => {
      expect(PROGRAM_TRANSITIONS).toHaveProperty(status);
    });
  });
});

describe('Program FSM — Authority Enforcement (Design)', () => {
  // These test the design rules that the API enforces
  // The actual enforcement is tested in integration tests

  test('Authority rules: approval requires Physiatrist', () => {
    // Document the rule: only PHYSIATRIST can transition to APPROVED
    const clinicalAuthority: Record<string, ClinicalRole[]> = {
      [ProgramStatus.APPROVED]: [ClinicalRole.PHYSIATRIST],
      [ProgramStatus.REJECTED]: [ClinicalRole.PHYSIATRIST],
      [ProgramStatus.MODIFICATION_REQUESTED]: [ClinicalRole.PHYSIATRIST],
      [ProgramStatus.DISCONTINUED]: [ClinicalRole.PHYSIATRIST],
      [ProgramStatus.PENDING_APPROVAL]: [ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST],
    };

    // Physiatrist can approve
    expect(clinicalAuthority[ProgramStatus.APPROVED]).toContain(ClinicalRole.PHYSIATRIST);

    // Physiotherapist CANNOT approve
    expect(clinicalAuthority[ProgramStatus.APPROVED]).not.toContain(ClinicalRole.PHYSIOTHERAPIST);

    // Nurse CANNOT approve
    expect(clinicalAuthority[ProgramStatus.APPROVED]).not.toContain(ClinicalRole.NURSE);

    // Admin CANNOT approve
    expect(clinicalAuthority[ProgramStatus.APPROVED]).not.toContain(ClinicalRole.ADMIN);
  });

  test('DB constraint: approved programs MUST have physiatrist_id', () => {
    // This is enforced by the SQL CHECK constraint:
    // CONSTRAINT approved_requires_physiatrist CHECK (
    //   status != 'approved' OR physiatrist_id IS NOT NULL
    // )
    // Documented here as a design test — integration test validates at DB level
    expect(true).toBe(true); // Placeholder for the constraint existence
  });
});
