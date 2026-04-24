/**
 * Zod Validation Schema Tests
 *
 * Validates that schema rules match clinical requirements:
 * - Password complexity
 * - TOTP format
 * - SCI injury level format
 * - MAS/PSFS/FIM ranges
 * - Care interval bounds
 * - Vital sign ranges
 * - Medication exception reasons
 * - Session duration limits
 * - Break-glass justification minimum
 */
import {
  loginSchema, passwordSchema, mfaVerifySchema,
  subdomainSchema, tenantRegistrationSchema,
  createUserSchema, clinicalRoleSchema,
  createPatientSchema, sciProfileSchema, injuryLevelSchema,
  careConfigurationSchema, dischargeSchema, createRoomSchema,
  catheterizationSchema, bowelRoutineSchema, vitalSignsSchema,
  adlCareSchema, incontinenceSchema, fluidIntakeSchema, nutritionSchema,
  medicationAdministrationSchema,
  createMedicationSchema,
  createProgramSchema, scheduleSessionSchema,
  cancelSessionSchema, missedSessionSchema,
  activateBreakGlassSchema,
  reportRequestSchema,
  fimAssessmentSchema, masAssessmentSchema, psfsAssessmentSchema,
  paginationSchema, dateRangeSchema,
} from '@rehabflow/shared';

// ============================================================
// Auth
// ============================================================

describe('Auth Schemas', () => {
  test('Login requires email and password', () => {
    expect(() => loginSchema.parse({})).toThrow();
    expect(() => loginSchema.parse({ email: 'bad' })).toThrow();
    expect(loginSchema.parse({ email: 'user@test.com', password: 'x' })).toBeTruthy();
  });

  test('Password requires 12+ chars, upper, lower, digit, special', () => {
    expect(() => passwordSchema.parse('short')).toThrow();
    expect(() => passwordSchema.parse('alllowercase1!')).toThrow(); // no uppercase
    expect(() => passwordSchema.parse('ALLUPPERCASE1!')).toThrow(); // no lowercase
    expect(() => passwordSchema.parse('NoSpecialChar1')).toThrow();
    expect(passwordSchema.parse('Valid_Pass123!')).toBe('Valid_Pass123!');
  });

  test('MFA code must be exactly 6 digits', () => {
    expect(() => mfaVerifySchema.parse({ totpCode: '12345' })).toThrow();
    expect(() => mfaVerifySchema.parse({ totpCode: 'abcdef' })).toThrow();
    expect(mfaVerifySchema.parse({
      totpCode: '123456',
      preMfaToken: 'token',
    })).toBeTruthy();
  });
});

// ============================================================
// Tenant
// ============================================================

describe('Tenant Schemas', () => {
  test('Subdomain: 3-63 chars, lowercase, alphanumeric + hyphens', () => {
    expect(() => subdomainSchema.parse('ab')).toThrow(); // too short
    expect(() => subdomainSchema.parse('A')).toThrow(); // uppercase
    expect(() => subdomainSchema.parse('-start')).toThrow(); // starts with hyphen
    expect(subdomainSchema.parse('cairo-rehab')).toBe('cairo-rehab');
    expect(subdomainSchema.parse('center123')).toBe('center123');
  });
});

// ============================================================
// Clinical Roles
// ============================================================

describe('Role Schemas', () => {
  test('Accepts all 6 immutable roles', () => {
    ['Admin', 'Physiatrist', 'Physiotherapist', 'Nurse', 'Nurse Supervisor', 'Reception'].forEach(role => {
      expect(clinicalRoleSchema.parse(role)).toBe(role);
    });
  });

  test('Rejects unknown roles', () => {
    expect(() => clinicalRoleSchema.parse('SuperAdmin')).toThrow();
    expect(() => clinicalRoleSchema.parse('CNA')).toThrow();
  });
});

// ============================================================
// SCI Profile
// ============================================================

describe('SCI Profile Schemas', () => {
  test('Injury level validates SCI format', () => {
    expect(injuryLevelSchema.parse('C5')).toBe('C5');
    expect(injuryLevelSchema.parse('T4')).toBe('T4');
    expect(injuryLevelSchema.parse('T12')).toBe('T12');
    expect(injuryLevelSchema.parse('L1')).toBe('L1');
    expect(injuryLevelSchema.parse('S3')).toBe('S3');
    expect(() => injuryLevelSchema.parse('C9')).toThrow(); // C only goes to 8
    expect(() => injuryLevelSchema.parse('T13')).toThrow(); // T only goes to 12
    expect(() => injuryLevelSchema.parse('L6')).toThrow(); // L only goes to 5
    expect(() => injuryLevelSchema.parse('X1')).toThrow();
  });

  test('MAS baseline: valid values only', () => {
    const masField = sciProfileSchema.shape.masBaseline;
    expect(masField.parse(0)).toBe(0);
    expect(masField.parse(1)).toBe(1);
    expect(masField.parse(1.5)).toBe(1.5); // 1+
    expect(masField.parse(4)).toBe(4);
    expect(() => masField.parse(0.5)).toThrow();
    expect(() => masField.parse(5)).toThrow();
  });

  test('PSFS baseline: 0-4 integer', () => {
    const psfsField = sciProfileSchema.shape.psfsBaseline;
    expect(psfsField.parse(0)).toBe(0);
    expect(psfsField.parse(4)).toBe(4);
    expect(() => psfsField.parse(5)).toThrow();
    expect(() => psfsField.parse(-1)).toThrow();
  });

  test('FIM admission: 18-126', () => {
    const fimField = sciProfileSchema.shape.fimAdmissionScore;
    expect(fimField.parse(18)).toBe(18);
    expect(fimField.parse(126)).toBe(126);
    expect(() => fimField.parse(17)).toThrow();
    expect(() => fimField.parse(127)).toThrow();
  });
});

// ============================================================
// Care Configuration
// ============================================================

describe('Care Configuration Schemas', () => {
  test('Catheterization interval: 180-360 min (3-6h)', () => {
    expect(careConfigurationSchema.parse({ catheterizationIntervalMin: 240 }).catheterizationIntervalMin).toBe(240);
    expect(() => careConfigurationSchema.parse({ catheterizationIntervalMin: 100 })).toThrow();
    expect(() => careConfigurationSchema.parse({ catheterizationIntervalMin: 400 })).toThrow();
  });

  test('Bowel interval: 1440-2880 min (24-48h)', () => {
    expect(careConfigurationSchema.parse({ bowelRoutineIntervalMin: 1440 }).bowelRoutineIntervalMin).toBe(1440);
    expect(() => careConfigurationSchema.parse({ bowelRoutineIntervalMin: 720 })).toThrow();
  });

  test('Defaults are applied when not provided', () => {
    const parsed = careConfigurationSchema.parse({});
    expect(parsed.catheterizationIntervalMin).toBe(240);
    expect(parsed.vitalSignsIntervalMin).toBe(480);
    expect(parsed.positioningIntervalMin).toBe(120);
    expect(parsed.bpSystolicCritical).toBe(150); // AD threshold
  });
});

// ============================================================
// Clinical Logs
// ============================================================

describe('Clinical Log Schemas', () => {
  const validBase = { patientId: '00000000-0000-0000-0000-000000000001', admissionId: '00000000-0000-0000-0000-000000000002' };

  test('Catheterization: volume 0-2000mL', () => {
    expect(catheterizationSchema.parse({ ...validBase, volumeMl: 350 })).toBeTruthy();
    expect(() => catheterizationSchema.parse({ ...validBase, volumeMl: -1 })).toThrow();
    expect(() => catheterizationSchema.parse({ ...validBase, volumeMl: 2001 })).toThrow();
  });

  test('Vital signs: at least one measurement required', () => {
    expect(() => vitalSignsSchema.parse({ ...validBase })).toThrow();
    expect(vitalSignsSchema.parse({ ...validBase, bpSystolic: 120 })).toBeTruthy();
    expect(vitalSignsSchema.parse({ ...validBase, heartRate: 72 })).toBeTruthy();
    expect(vitalSignsSchema.parse({ ...validBase, spo2: 98 })).toBeTruthy();
  });

  test('Vital signs: valid ranges', () => {
    expect(() => vitalSignsSchema.parse({ ...validBase, bpSystolic: 301 })).toThrow();
    expect(() => vitalSignsSchema.parse({ ...validBase, spo2: 101 })).toThrow();
    expect(() => vitalSignsSchema.parse({ ...validBase, painScore: 11 })).toThrow();
    expect(vitalSignsSchema.parse({ ...validBase, temperatureC: 36.8 })).toBeTruthy();
  });

  test('Nutrition: percentage 0-100', () => {
    expect(nutritionSchema.parse({ ...validBase, mealSlot: 'lunch', percentageConsumed: 75 })).toBeTruthy();
    expect(() => nutritionSchema.parse({ ...validBase, mealSlot: 'lunch', percentageConsumed: 101 })).toThrow();
    expect(() => nutritionSchema.parse({ ...validBase, mealSlot: 'lunch', percentageConsumed: -1 })).toThrow();
  });

  test('Fluid intake: volume 1-5000mL', () => {
    expect(fluidIntakeSchema.parse({ ...validBase, fluidType: 'water', volumeMl: 250 })).toBeTruthy();
    expect(() => fluidIntakeSchema.parse({ ...validBase, fluidType: 'water', volumeMl: 0 })).toThrow();
    expect(() => fluidIntakeSchema.parse({ ...validBase, fluidType: 'water', volumeMl: 5001 })).toThrow();
  });

  test('Medication: exception reason required for non-given', () => {
    expect(medicationAdministrationSchema.parse({ ...validBase, status: 'given' })).toBeTruthy();
    expect(() => medicationAdministrationSchema.parse({ ...validBase, status: 'refused' })).toThrow();
    expect(medicationAdministrationSchema.parse({
      ...validBase, status: 'refused', exceptionReason: 'Patient declined',
    })).toBeTruthy();
  });
});

// ============================================================
// Therapy
// ============================================================

describe('Therapy Schemas', () => {
  test('Program requires at least one goal', () => {
    expect(() => createProgramSchema.parse({
      patientId: '00000000-0000-0000-0000-000000000001',
      admissionId: '00000000-0000-0000-0000-000000000002',
      programName: 'Test', goals: [],
    })).toThrow();
  });

  test('Session duration: 15-180 minutes', () => {
    const base = {
      programId: '00000000-0000-0000-0000-000000000001',
      patientId: '00000000-0000-0000-0000-000000000002',
      admissionId: '00000000-0000-0000-0000-000000000003',
      assignedPhysiotherapist: '00000000-0000-0000-0000-000000000004',
      scheduledStart: '2026-05-01T09:00:00Z',
    };

    // 10 min = too short
    expect(() => scheduleSessionSchema.parse({
      ...base, scheduledEnd: '2026-05-01T09:10:00Z',
    })).toThrow();

    // 60 min = valid
    expect(scheduleSessionSchema.parse({
      ...base, scheduledEnd: '2026-05-01T10:00:00Z',
    })).toBeTruthy();

    // End before start = invalid
    expect(() => scheduleSessionSchema.parse({
      ...base, scheduledEnd: '2026-05-01T08:00:00Z',
    })).toThrow();
  });

  test('Cancel/missed require reason', () => {
    expect(() => cancelSessionSchema.parse({})).toThrow();
    expect(() => missedSessionSchema.parse({})).toThrow();
    expect(cancelSessionSchema.parse({ cancellationReason: 'Patient ill' })).toBeTruthy();
    expect(missedSessionSchema.parse({ missedReason: 'Therapist unavailable' })).toBeTruthy();
  });
});

// ============================================================
// Break-Glass
// ============================================================

describe('Break-Glass Schemas', () => {
  test('Justification minimum 20 characters', () => {
    expect(() => activateBreakGlassSchema.parse({
      breakGlassType: 'clinical',
      patientId: '00000000-0000-0000-0000-000000000001',
      justification: 'too short',
    })).toThrow();

    expect(activateBreakGlassSchema.parse({
      breakGlassType: 'clinical',
      patientId: '00000000-0000-0000-0000-000000000001',
      justification: 'Patient AD crisis, physiatrist unreachable, need med override',
    })).toBeTruthy();
  });

  test('Clinical type requires patient ID', () => {
    expect(() => activateBreakGlassSchema.parse({
      breakGlassType: 'clinical',
      justification: 'Valid justification that is long enough for the requirement',
    })).toThrow();
  });

  test('Duration max 60 minutes', () => {
    expect(() => activateBreakGlassSchema.parse({
      breakGlassType: 'clinical',
      patientId: '00000000-0000-0000-0000-000000000001',
      justification: 'Valid justification that is long enough for the requirement',
      durationMinutes: 120,
    })).toThrow();
  });
});

// ============================================================
// Reports
// ============================================================

describe('Report Schemas', () => {
  test('Custom range requires both dates', () => {
    expect(() => reportRequestSchema.parse({ type: 'custom_range' })).toThrow();
    expect(reportRequestSchema.parse({
      type: 'custom_range', startDate: '2026-04-01', endDate: '2026-04-15',
    })).toBeTruthy();
  });

  test('End date must be after start date', () => {
    expect(() => reportRequestSchema.parse({
      type: 'custom_range', startDate: '2026-04-15', endDate: '2026-04-01',
    })).toThrow();
  });
});

// ============================================================
// Common
// ============================================================

describe('Common Schemas', () => {
  test('Pagination defaults', () => {
    const parsed = paginationSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
  });

  test('Pagination limits', () => {
    expect(() => paginationSchema.parse({ page: 0 })).toThrow();
    expect(() => paginationSchema.parse({ limit: 200 })).toThrow();
  });

  test('Date range validates order', () => {
    expect(dateRangeSchema.parse({ startDate: '2026-04-01', endDate: '2026-04-15' })).toBeTruthy();
    expect(() => dateRangeSchema.parse({ startDate: '2026-04-15', endDate: '2026-04-01' })).toThrow();
  });
});
