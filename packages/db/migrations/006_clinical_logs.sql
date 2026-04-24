-- ============================================================
-- Migration 006: Clinical Bedside Logs (6 types) + Vitals
-- All logs are IMMUTABLE after submission.
-- Corrections create new records linked to originals.
-- Performance target: <200ms create time.
-- ============================================================

-- Catheterization logs
CREATE TABLE catheterization_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  -- Clinical data
  volume_ml       INTEGER NOT NULL CHECK (volume_ml >= 0 AND volume_ml <= 2000),
  catheter_type   TEXT NOT NULL DEFAULT 'intermittent',
  residual_volume_ml INTEGER CHECK (residual_volume_ml >= 0),
  appearance      TEXT, -- clear, cloudy, bloody, etc.
  odor            TEXT, -- normal, foul, etc.
  complications   TEXT,
  symptoms_noted  BOOLEAN NOT NULL DEFAULT false,

  -- Timing
  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(), -- ALWAYS use for timer calculations
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Overdue tracking
  is_overdue      BOOLEAN NOT NULL DEFAULT false,
  overdue_minutes INTEGER DEFAULT 0,

  -- Correction chain (append-only model)
  corrects_log_id UUID REFERENCES catheterization_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,

  -- Task linkage
  alert_id        UUID,
  task_id         UUID,

  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bowel routine logs
CREATE TABLE bowel_routine_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  bristol_scale   bristol_scale,
  method          bowel_management NOT NULL,
  result          TEXT NOT NULL, -- 'effective', 'partially_effective', 'ineffective'
  assistance      assistance_level NOT NULL DEFAULT 'total_assist',
  duration_minutes INTEGER,
  complications   TEXT,

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_overdue      BOOLEAN NOT NULL DEFAULT false,
  overdue_minutes INTEGER DEFAULT 0,

  corrects_log_id UUID REFERENCES bowel_routine_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  alert_id        UUID,
  task_id         UUID,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Incontinence logs (event-driven, Tier 2)
CREATE TABLE incontinence_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  incontinence_type TEXT NOT NULL, -- 'bladder', 'bowel', 'both'
  severity        TEXT NOT NULL, -- 'small', 'moderate', 'large'
  containment     TEXT, -- 'pad', 'brief', 'none'

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  corrects_log_id UUID REFERENCES incontinence_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fluid intake logs (event-driven, Tier 2)
CREATE TABLE fluid_intake_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  fluid_type      TEXT NOT NULL, -- 'water', 'juice', 'iv', etc.
  volume_ml       INTEGER NOT NULL CHECK (volume_ml > 0 AND volume_ml <= 5000),
  route           TEXT NOT NULL DEFAULT 'oral', -- 'oral', 'iv', 'tube'

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  corrects_log_id UUID REFERENCES fluid_intake_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Nutrition logs (meal-based, Tier 2)
CREATE TABLE nutrition_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  meal_slot       TEXT NOT NULL, -- 'breakfast', 'lunch', 'dinner', 'snack'
  percentage_consumed INTEGER NOT NULL CHECK (percentage_consumed BETWEEN 0 AND 100),
  route           TEXT NOT NULL DEFAULT 'oral', -- 'oral', 'tube', 'tpn'
  supplements     TEXT,
  dietary_notes   TEXT,

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  corrects_log_id UUID REFERENCES nutrition_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ADL Care logs (some subtypes interval-driven)
CREATE TABLE adl_care_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  care_subtype    TEXT NOT NULL, -- 'positioning', 'bathing', 'grooming', 'dressing', 'skin_inspection', 'oral_hygiene'
  assistance      assistance_level NOT NULL,
  skin_status     TEXT, -- For skin_inspection: 'intact', 'redness', 'stage_1', etc.
  position_change TEXT, -- For positioning: 'left_side', 'right_side', 'supine', 'prone', 'elevated'
  duration_minutes INTEGER,

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_overdue      BOOLEAN NOT NULL DEFAULT false,
  overdue_minutes INTEGER DEFAULT 0,

  corrects_log_id UUID REFERENCES adl_care_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  alert_id        UUID,
  task_id         UUID,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vital signs logs
CREATE TABLE vital_signs_logs (
  log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  logged_by       UUID NOT NULL REFERENCES users(user_id),

  -- All nullable to allow partial entry (Vitals §1.1)
  bp_systolic     INTEGER CHECK (bp_systolic BETWEEN 40 AND 300),
  bp_diastolic    INTEGER CHECK (bp_diastolic BETWEEN 20 AND 200),
  heart_rate      INTEGER CHECK (heart_rate BETWEEN 20 AND 250),
  temperature_c   NUMERIC(4,1) CHECK (temperature_c BETWEEN 30.0 AND 45.0),
  spo2            INTEGER CHECK (spo2 BETWEEN 50 AND 100),
  respiratory_rate INTEGER CHECK (respiratory_rate BETWEEN 4 AND 60),
  pain_score      INTEGER CHECK (pain_score BETWEEN 0 AND 10),

  -- Position during measurement
  measurement_position TEXT, -- 'sitting', 'supine', 'standing'

  occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documented_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_overdue      BOOLEAN NOT NULL DEFAULT false,
  overdue_minutes INTEGER DEFAULT 0,

  -- Abnormal flags (set on submission)
  has_abnormal_values BOOLEAN NOT NULL DEFAULT false,
  abnormal_details JSONB DEFAULT '{}', -- Which values triggered alerts

  corrects_log_id UUID REFERENCES vital_signs_logs(log_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,
  alert_id        UUID,
  task_id         UUID,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes for all log tables
CREATE INDEX idx_catheter_patient ON catheterization_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_catheter_admission ON catheterization_logs(admission_id, occurred_at DESC);
CREATE INDEX idx_bowel_patient ON bowel_routine_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_bowel_admission ON bowel_routine_logs(admission_id, occurred_at DESC);
CREATE INDEX idx_incontinence_patient ON incontinence_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_fluid_patient ON fluid_intake_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_nutrition_patient ON nutrition_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_adl_patient ON adl_care_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_adl_subtype ON adl_care_logs(care_subtype, occurred_at DESC);
CREATE INDEX idx_vitals_patient ON vital_signs_logs(tenant_id, patient_id, occurred_at DESC);
CREATE INDEX idx_vitals_admission ON vital_signs_logs(admission_id, occurred_at DESC);
CREATE INDEX idx_vitals_abnormal ON vital_signs_logs(tenant_id, has_abnormal_values) WHERE has_abnormal_values = true;
