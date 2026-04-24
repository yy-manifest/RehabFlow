-- ============================================================
-- SYNTHETIC SEED DATA — ZERO PHI
-- All names, dates, and values are fictional.
-- For development and testing only.
-- ============================================================

-- ============================================================
-- 1. Create a sample tenant
-- ============================================================
INSERT INTO tenants (tenant_id, name, subdomain, status, facility_type, location, timezone, phone, max_beds, max_users)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Cairo SCI Rehabilitation Center',
  'cairo-rehab',
  'active',
  'Acute',
  'Cairo, Egypt',
  'Africa/Cairo',
  '+20-2-1234-5678',
  30,
  50
);

-- ============================================================
-- 2. Create users (all roles) — password is "RehabFlow2026!"
-- bcrypt hash of "RehabFlow2026!" with 12 rounds
-- ============================================================
-- Using a pre-computed hash for the seed (all same password for dev)
-- In production, passwords would be unique per user

INSERT INTO users (user_id, tenant_id, email, password_hash, first_name, last_name, phone, is_active, mfa_enabled)
VALUES
  -- Admin
  ('aaaa0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111',
   'admin@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Ahmed', 'Hassan', '+20-100-000-0001', true, false),

  -- Physiatrist
  ('aaaa0001-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111',
   'dr.khalil@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Khalil', 'Mostafa', '+20-100-000-0002', true, false),

  -- Physiotherapist
  ('aaaa0001-0001-0001-0001-000000000003', '11111111-1111-1111-1111-111111111111',
   'pt.sara@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Sara', 'Ibrahim', '+20-100-000-0003', true, false),

  -- Nurse
  ('aaaa0001-0001-0001-0001-000000000004', '11111111-1111-1111-1111-111111111111',
   'nurse.fatima@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Fatima', 'Ali', '+20-100-000-0004', true, false),

  -- Nurse Supervisor
  ('aaaa0001-0001-0001-0001-000000000005', '11111111-1111-1111-1111-111111111111',
   'ns.mariam@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Mariam', 'Nasser', '+20-100-000-0005', true, false),

  -- Reception
  ('aaaa0001-0001-0001-0001-000000000006', '11111111-1111-1111-1111-111111111111',
   'reception@cairo-rehab.rehabflow.app',
   '$2a$12$LJ3m7cMV0TRSqO4TqGHWxOY5pgPP0XGpWP.aLrqP0.sCXfjbVgPOe',
   'Omar', 'Farouk', '+20-100-000-0006', true, false);

-- Assign roles
INSERT INTO user_roles (user_id, tenant_id, role, assigned_by) VALUES
  ('aaaa0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111', 'Admin', 'aaaa0001-0001-0001-0001-000000000001'),
  ('aaaa0001-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111', 'Physiatrist', 'aaaa0001-0001-0001-0001-000000000001'),
  ('aaaa0001-0001-0001-0001-000000000003', '11111111-1111-1111-1111-111111111111', 'Physiotherapist', 'aaaa0001-0001-0001-0001-000000000001'),
  ('aaaa0001-0001-0001-0001-000000000004', '11111111-1111-1111-1111-111111111111', 'Nurse', 'aaaa0001-0001-0001-0001-000000000001'),
  ('aaaa0001-0001-0001-0001-000000000005', '11111111-1111-1111-1111-111111111111', 'Nurse Supervisor', 'aaaa0001-0001-0001-0001-000000000001'),
  ('aaaa0001-0001-0001-0001-000000000006', '11111111-1111-1111-1111-111111111111', 'Reception', 'aaaa0001-0001-0001-0001-000000000001');

-- ============================================================
-- 3. Create rooms
-- ============================================================
INSERT INTO rooms (room_id, tenant_id, room_name, default_bed_label, floor, ward, status) VALUES
  ('bbbb0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111', '101', 'A', '1', 'SCI Unit A', 'occupied'),
  ('bbbb0001-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111', '102', 'A', '1', 'SCI Unit A', 'occupied'),
  ('bbbb0001-0001-0001-0001-000000000003', '11111111-1111-1111-1111-111111111111', '103', 'A', '1', 'SCI Unit A', 'available'),
  ('bbbb0001-0001-0001-0001-000000000004', '11111111-1111-1111-1111-111111111111', '201', 'A', '2', 'SCI Unit B', 'available'),
  ('bbbb0001-0001-0001-0001-000000000005', '11111111-1111-1111-1111-111111111111', '202', 'A', '2', 'SCI Unit B', 'available'),
  ('bbbb0001-0001-0001-0001-000000000006', '11111111-1111-1111-1111-111111111111', '203', 'A', '2', 'SCI Unit B', 'maintenance');

-- ============================================================
-- 4. Create synthetic patients
-- ============================================================
INSERT INTO patients (patient_id, tenant_id, mrn, first_name, last_name, date_of_birth, gender, blood_type, allergies, created_by) VALUES
  ('cccc0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111',
   'MRN-2026-001', 'Test_Youssef', 'Test_Mansour', '1985-03-15', 'Male', 'A+', '[]',
   'aaaa0001-0001-0001-0001-000000000006'),

  ('cccc0001-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111',
   'MRN-2026-002', 'Test_Layla', 'Test_Abdel', '1992-07-22', 'Female', 'O+', '["Penicillin"]',
   'aaaa0001-0001-0001-0001-000000000006');

-- Clinical profiles
INSERT INTO patient_clinical_profiles (tenant_id, patient_id, injury_level, injury_region, injury_completeness, asia_grade, date_of_injury, bladder_management, bowel_management, autonomic_dysreflexia_risk, pressure_injury_risk, fim_admission_score, assessed_by) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001',
   'C5', 'cervical', 'incomplete', 'C', '2025-11-01',
   'intermittent_catheterization', 'digital_stimulation', true, true, 45,
   'aaaa0001-0001-0001-0001-000000000002'),

  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000002',
   'T4', 'thoracic', 'complete', 'A', '2025-09-15',
   'intermittent_catheterization', 'suppository', true, true, 32,
   'aaaa0001-0001-0001-0001-000000000002');

-- ============================================================
-- 5. Create admissions (both activated)
-- ============================================================
INSERT INTO admissions (admission_id, tenant_id, patient_id, room_id, bed_label, status, admitted_at, activated_at, activated_by, transfer_from, created_by) VALUES
  ('dddd0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111',
   'cccc0001-0001-0001-0001-000000000001', 'bbbb0001-0001-0001-0001-000000000001', 'A',
   'active_care', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days',
   'aaaa0001-0001-0001-0001-000000000002', 'ICU Transfer',
   'aaaa0001-0001-0001-0001-000000000006'),

  ('dddd0001-0001-0001-0001-000000000002', '11111111-1111-1111-1111-111111111111',
   'cccc0001-0001-0001-0001-000000000002', 'bbbb0001-0001-0001-0001-000000000002', 'A',
   'active_care', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days',
   'aaaa0001-0001-0001-0001-000000000002', 'Acute Care Hospital',
   'aaaa0001-0001-0001-0001-000000000006');

-- Care configurations (activated)
INSERT INTO care_configurations (tenant_id, patient_id, admission_id, catheterization_interval_min, bowel_routine_interval_min, vital_signs_interval_min, positioning_interval_min, bp_systolic_critical, is_provisional, configured_by, approved_by, approved_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001', 'dddd0001-0001-0001-0001-000000000001',
   240, 1440, 480, 120, 150, false,
   'aaaa0001-0001-0001-0001-000000000004', 'aaaa0001-0001-0001-0001-000000000002', NOW() - INTERVAL '5 days'),

  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000002', 'dddd0001-0001-0001-0001-000000000002',
   240, 2880, 360, 120, 150, false,
   'aaaa0001-0001-0001-0001-000000000004', 'aaaa0001-0001-0001-0001-000000000002', NOW() - INTERVAL '10 days');

-- ============================================================
-- 6. Sample clinical logs
-- ============================================================

-- Catheterization logs for patient 1
INSERT INTO catheterization_logs (tenant_id, patient_id, admission_id, logged_by, volume_ml, catheter_type, appearance, occurred_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001', 'dddd0001-0001-0001-0001-000000000001',
   'aaaa0001-0001-0001-0001-000000000004', 350, 'intermittent', 'clear', NOW() - INTERVAL '2 hours'),
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001', 'dddd0001-0001-0001-0001-000000000001',
   'aaaa0001-0001-0001-0001-000000000004', 400, 'intermittent', 'clear', NOW() - INTERVAL '6 hours');

-- Vital signs for patient 1
INSERT INTO vital_signs_logs (tenant_id, patient_id, admission_id, logged_by, bp_systolic, bp_diastolic, heart_rate, temperature_c, spo2, respiratory_rate, pain_score, has_abnormal_values, occurred_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001', 'dddd0001-0001-0001-0001-000000000001',
   'aaaa0001-0001-0001-0001-000000000004', 125, 82, 78, 36.8, 97, 16, 3, false, NOW() - INTERVAL '1 hour'),
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000001', 'dddd0001-0001-0001-0001-000000000001',
   'aaaa0001-0001-0001-0001-000000000004', 118, 76, 72, 36.6, 98, 14, 2, false, NOW() - INTERVAL '5 hours');

-- ADL care for patient 2
INSERT INTO adl_care_logs (tenant_id, patient_id, admission_id, logged_by, care_subtype, assistance, position_change, occurred_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000002', 'dddd0001-0001-0001-0001-000000000002',
   'aaaa0001-0001-0001-0001-000000000004', 'positioning', 'total_assist', 'left_side', NOW() - INTERVAL '1 hour');

-- ============================================================
-- 7. Sample therapy program (pending approval)
-- ============================================================
INSERT INTO physiotherapy_programs (program_id, tenant_id, patient_id, admission_id, program_name, description, goals, frequency_per_week, duration_weeks, session_duration_minutes, status, submitted_at, created_by) VALUES
  ('eeee0001-0001-0001-0001-000000000001', '11111111-1111-1111-1111-111111111111',
   'cccc0001-0001-0001-0001-000000000002', 'dddd0001-0001-0001-0001-000000000002',
   'Progressive Weight-Bearing & Transfer Training',
   'Graduated weight-bearing program for T4 Complete ASIA A patient with bone density considerations',
   '["Achieve safe standing frame tolerance","Progress to slide-board transfers","Strengthen upper extremities for transfer independence"]',
   5, 8, 60, 'pending_approval', NOW() - INTERVAL '1 day',
   'aaaa0001-0001-0001-0001-000000000003');

INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by) VALUES
  ('11111111-1111-1111-1111-111111111111', 'eeee0001-0001-0001-0001-000000000001', 'draft', 'draft', 'aaaa0001-0001-0001-0001-000000000003'),
  ('11111111-1111-1111-1111-111111111111', 'eeee0001-0001-0001-0001-000000000001', 'draft', 'pending_approval', 'aaaa0001-0001-0001-0001-000000000003');

-- ============================================================
-- 8. Sample exercise library
-- ============================================================
INSERT INTO exercise_library (tenant_id, name, description, category, target_area, created_by) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Standing Frame Tolerance', 'Gradually increase standing frame duration', 'balance', 'lower_extremity', 'aaaa0001-0001-0001-0001-000000000003'),
  ('11111111-1111-1111-1111-111111111111', 'Slide-Board Transfers', 'Lateral transfers using slide board', 'transfer', 'upper_extremity', 'aaaa0001-0001-0001-0001-000000000003'),
  ('11111111-1111-1111-1111-111111111111', 'Seated Push-Ups', 'Wheelchair push-ups for pressure relief', 'strengthening', 'upper_extremity', 'aaaa0001-0001-0001-0001-000000000003'),
  ('11111111-1111-1111-1111-111111111111', 'Respiratory Strengthening', 'Incentive spirometry and cough techniques', 'strengthening', 'respiratory', 'aaaa0001-0001-0001-0001-000000000003');

-- ============================================================
-- 9. Sample alert (overdue catheterization for patient 2)
-- ============================================================
INSERT INTO alerts (tenant_id, patient_id, admission_id, alert_type, priority, status, title, description, care_type, due_at) VALUES
  ('11111111-1111-1111-1111-111111111111', 'cccc0001-0001-0001-0001-000000000002', 'dddd0001-0001-0001-0001-000000000002',
   'care_overdue', 'high', 'active',
   'Catheterization — overdue',
   'Catheterization is 45 minutes overdue for Test_Layla Test_Abdel',
   'catheterization',
   NOW() - INTERVAL '45 minutes');

-- Done!
-- Access via: cairo-rehab.localhost:3000
-- Credentials: nurse.fatima@cairo-rehab.rehabflow.app / RehabFlow2026!
