-- ============================================================
-- Migration 001: Extensions and Custom Types
-- RehabFlow — Multi-tenant SCI Rehabilitation Platform
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- ENUM TYPES — Immutable domain vocabulary
-- ============================================================

-- Tenant
CREATE TYPE tenant_status AS ENUM ('provisioning', 'active', 'suspended', 'deactivated');
CREATE TYPE facility_type AS ENUM ('Acute', 'Sub-Acute', 'Long-term');

-- Workforce roles (6 immutable — ADR-003)
CREATE TYPE clinical_role AS ENUM (
  'Admin',
  'Physiatrist',
  'Physiotherapist',
  'Nurse',
  'Nurse Supervisor',
  'Reception'
);

-- Admission
CREATE TYPE admission_status AS ENUM ('intake', 'admitted', 'active_care', 'discharged', 'cancelled');
CREATE TYPE room_status AS ENUM ('available', 'occupied', 'maintenance', 'inactive');

-- Therapy programs
CREATE TYPE program_status AS ENUM (
  'draft', 'pending_approval', 'approved', 'rejected',
  'modification_requested', 'expired', 'discontinued'
);
CREATE TYPE session_status AS ENUM (
  'scheduled', 'in_progress', 'completed', 'cancelled', 'missed', 'no_show'
);
CREATE TYPE session_type AS ENUM (
  'physiotherapy', 'reassessment', 'consultation',
  'mobility_training', 'transfer_training', 'other'
);

-- Clinical logs
CREATE TYPE log_type AS ENUM (
  'catheterization', 'bowel_routine', 'incontinence',
  'fluid_intake', 'nutrition', 'vital_signs', 'medication', 'adl_care'
);
CREATE TYPE assistance_level AS ENUM (
  'total_assist', 'maximal_assist', 'moderate_assist',
  'minimal_assist', 'supervision', 'modified_independent', 'independent'
);
CREATE TYPE bristol_scale AS ENUM ('1','2','3','4','5','6','7');

-- Medications
CREATE TYPE medication_admin_status AS ENUM (
  'given', 'delayed', 'refused', 'held', 'missed', 'unavailable'
);
CREATE TYPE medication_frequency AS ENUM ('scheduled', 'prn', 'stat', 'continuous');
CREATE TYPE medication_route AS ENUM (
  'oral', 'iv', 'im', 'subcutaneous', 'topical',
  'rectal', 'inhalation', 'sublingual', 'transdermal', 'other'
);

-- Alerts / Tasks
CREATE TYPE alert_type AS ENUM (
  'care_due', 'care_overdue', 'care_critical',
  'abnormal_vitals', 'abnormal_findings',
  'medication_overdue', 'medication_critical',
  'approval_pending', 'approval_overdue',
  'session_missed', 'break_glass_activated'
);
CREATE TYPE alert_priority AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE alert_status AS ENUM (
  'active', 'acknowledged', 'resolved', 'escalated', 'dismissed', 'expired'
);
CREATE TYPE task_type AS ENUM (
  'perform_care', 'review_abnormality', 'approve_program',
  'acknowledge_alert', 'document_missed_care', 'review_break_glass'
);
CREATE TYPE task_status AS ENUM (
  'pending', 'in_progress', 'completed', 'cancelled', 'expired', 'reassigned'
);

-- Clinical domain
CREATE TYPE asia_grade AS ENUM ('A', 'B', 'C', 'D', 'E');
CREATE TYPE injury_completeness AS ENUM ('complete', 'incomplete');
CREATE TYPE bladder_management AS ENUM (
  'intermittent_catheterization', 'indwelling_catheter',
  'suprapubic_catheter', 'condom_catheter', 'spontaneous_voiding'
);
CREATE TYPE bowel_management AS ENUM (
  'digital_stimulation', 'suppository', 'mini_enema',
  'manual_evacuation', 'spontaneous'
);

-- Break-glass
CREATE TYPE break_glass_type AS ENUM ('clinical', 'engineering');
CREATE TYPE break_glass_status AS ENUM (
  'active', 'expired', 'revoked',
  'reviewed_appropriate', 'reviewed_deficient', 'reviewed_misuse'
);

-- Notification
CREATE TYPE notification_channel AS ENUM ('in_app');
