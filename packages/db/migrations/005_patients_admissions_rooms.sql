-- ============================================================
-- Migration 005: Patients, Clinical Profiles, Admissions, Rooms
-- A patient is NOT the same as an admission or room assignment.
-- Per validated Patient Data Model C-1.
-- ============================================================

-- Rooms — per Rooms & Beds Model
CREATE TABLE rooms (
  room_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  room_name       TEXT NOT NULL,
  default_bed_label TEXT,
  capacity        INTEGER NOT NULL DEFAULT 1 CHECK (capacity >= 1),
  status          room_status NOT NULL DEFAULT 'available',
  floor           TEXT,
  ward            TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (tenant_id, room_name)
);

-- Patient identity — longitudinal, persists across admissions
CREATE TABLE patients (
  patient_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  mrn             TEXT, -- Medical Record Number (optional, unique per tenant if set)
  first_name      TEXT NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 100),
  last_name       TEXT NOT NULL CHECK (char_length(last_name) BETWEEN 1 AND 100),
  date_of_birth   DATE NOT NULL,
  gender          TEXT NOT NULL,
  blood_type      TEXT,
  primary_language TEXT DEFAULT 'en',
  emergency_contact_name  TEXT,
  emergency_contact_phone TEXT,
  emergency_contact_relation TEXT,
  insurance_provider TEXT,
  insurance_policy_number TEXT,
  allergies       JSONB NOT NULL DEFAULT '[]',
  notes           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_by      UUID NOT NULL REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (tenant_id, mrn)
);

-- SCI clinical profile — separated from patient identity (C-3)
CREATE TABLE patient_clinical_profiles (
  profile_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id) ON DELETE CASCADE,

  -- Injury classification
  injury_level    TEXT NOT NULL, -- e.g. 'C5', 'T4', 'L1'
  injury_region   TEXT NOT NULL, -- cervical/thoracic/lumbar/sacral
  injury_completeness injury_completeness NOT NULL,
  asia_grade      asia_grade NOT NULL,
  date_of_injury  DATE,
  cause_of_injury TEXT,

  -- Bladder/bowel management
  bladder_management bladder_management NOT NULL DEFAULT 'intermittent_catheterization',
  bowel_management bowel_management NOT NULL DEFAULT 'digital_stimulation',

  -- Mobility and function
  mobility_status TEXT, -- Free text description of current mobility
  weight_bearing_status TEXT,

  -- Risk flags
  autonomic_dysreflexia_risk BOOLEAN NOT NULL DEFAULT false,
  pressure_injury_risk BOOLEAN NOT NULL DEFAULT false,
  fall_risk       BOOLEAN NOT NULL DEFAULT false,
  dvt_risk        BOOLEAN NOT NULL DEFAULT false,

  -- Spasticity baselines
  mas_baseline    NUMERIC(3,1), -- Modified Ashworth Scale (0, 1, 1.5, 2, 3, 4)
  psfs_baseline   INTEGER CHECK (psfs_baseline BETWEEN 0 AND 4),

  -- FIM baseline
  fim_admission_score INTEGER CHECK (fim_admission_score BETWEEN 18 AND 126),

  notes           TEXT,
  assessed_by     UUID REFERENCES users(user_id),
  assessed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- One active profile per patient per tenant
  UNIQUE (tenant_id, patient_id)
);

-- Admission episodes — separate from patient identity (C-1)
CREATE TABLE admissions (
  admission_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  room_id         UUID REFERENCES rooms(room_id),
  bed_label       TEXT, -- Display-level bed label from room context

  status          admission_status NOT NULL DEFAULT 'intake',

  -- Admission details
  admitted_at     TIMESTAMPTZ,
  activated_at    TIMESTAMPTZ, -- When physiatrist activated care engine
  activated_by    UUID REFERENCES users(user_id), -- Must be Physiatrist
  discharged_at   TIMESTAMPTZ,
  discharged_by   UUID REFERENCES users(user_id),
  discharge_reason TEXT,

  -- Transfer source
  transfer_from   TEXT, -- e.g. 'ICU', 'Acute Care Hospital'
  transfer_notes  TEXT,

  -- Metadata
  created_by      UUID NOT NULL REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Prevent duplicate active admissions
  CONSTRAINT one_active_admission_per_patient EXCLUDE USING gist (
    tenant_id WITH =,
    patient_id WITH =
  ) WHERE (status IN ('intake', 'admitted', 'active_care'))
);

-- Care configuration per patient per admission — drives the interval engine
CREATE TABLE care_configurations (
  config_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),

  -- Interval settings in minutes
  catheterization_interval_min INTEGER NOT NULL DEFAULT 240
    CHECK (catheterization_interval_min BETWEEN 180 AND 360),
  bowel_routine_interval_min INTEGER NOT NULL DEFAULT 1440
    CHECK (bowel_routine_interval_min BETWEEN 1440 AND 2880),
  vital_signs_interval_min INTEGER NOT NULL DEFAULT 480
    CHECK (vital_signs_interval_min BETWEEN 240 AND 480),
  positioning_interval_min INTEGER NOT NULL DEFAULT 120
    CHECK (positioning_interval_min BETWEEN 120 AND 240),

  -- Vital sign thresholds (patient-specific overrides)
  bp_systolic_high INTEGER NOT NULL DEFAULT 140,
  bp_systolic_critical INTEGER NOT NULL DEFAULT 150, -- AD threshold
  bp_diastolic_high INTEGER NOT NULL DEFAULT 90,
  hr_low INTEGER NOT NULL DEFAULT 60,
  hr_high INTEGER NOT NULL DEFAULT 100,
  temp_high_c NUMERIC(4,1) NOT NULL DEFAULT 37.8,
  spo2_low INTEGER NOT NULL DEFAULT 95,

  -- Configuration status
  is_provisional  BOOLEAN NOT NULL DEFAULT true, -- True until physiatrist activates
  configured_by   UUID NOT NULL REFERENCES users(user_id),
  approved_by     UUID REFERENCES users(user_id), -- Must be Physiatrist for activation
  approved_at     TIMESTAMPTZ,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (tenant_id, admission_id)
);

-- Staff assignments to patients
CREATE TABLE staff_assignments (
  assignment_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  user_id         UUID NOT NULL REFERENCES users(user_id),
  role            clinical_role NOT NULL,
  is_primary      BOOLEAN NOT NULL DEFAULT false,
  assigned_by     UUID NOT NULL REFERENCES users(user_id),
  assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at      TIMESTAMPTZ,

  -- One primary per role per patient per admission
  UNIQUE (tenant_id, patient_id, admission_id, user_id, role)
);

-- Indexes
CREATE INDEX idx_rooms_tenant ON rooms(tenant_id);
CREATE INDEX idx_rooms_status ON rooms(tenant_id, status);
CREATE INDEX idx_patients_tenant ON patients(tenant_id);
CREATE INDEX idx_patients_name ON patients(tenant_id, last_name, first_name);
CREATE INDEX idx_clinical_profiles_patient ON patient_clinical_profiles(patient_id);
CREATE INDEX idx_admissions_tenant ON admissions(tenant_id);
CREATE INDEX idx_admissions_patient ON admissions(patient_id);
CREATE INDEX idx_admissions_status ON admissions(tenant_id, status);
CREATE INDEX idx_admissions_room ON admissions(room_id) WHERE room_id IS NOT NULL;
CREATE INDEX idx_care_config_admission ON care_configurations(admission_id);
CREATE INDEX idx_staff_assignments_patient ON staff_assignments(patient_id, admission_id);
