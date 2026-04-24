-- ============================================================
-- Migration 007: Medication System
-- Versioned plans, schedules, due instances, MAR records.
-- Plan changes are high-authority events (Physiatrist-owned).
-- Administration records are immutable.
-- ============================================================

-- Medication plans (versioned — append-only for plan changes)
CREATE TABLE medications (
  medication_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),

  -- Versioning (H-1)
  supersedes_medication_id UUID REFERENCES medications(medication_id),
  version         INTEGER NOT NULL DEFAULT 1,

  -- Drug info
  medication_name TEXT NOT NULL,
  generic_name    TEXT,
  dose            TEXT NOT NULL, -- e.g. '500 mg', '10 mL'
  route           medication_route NOT NULL,
  frequency_type  medication_frequency NOT NULL,
  schedule_pattern JSONB, -- e.g. {"times": ["08:00","20:00"]} for scheduled

  -- Status
  is_active       BOOLEAN NOT NULL DEFAULT true,
  start_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date        DATE,
  discontinued_at TIMESTAMPTZ,
  discontinued_by UUID REFERENCES users(user_id),
  discontinue_reason TEXT,

  -- Clinical authority
  prescribed_by   UUID NOT NULL REFERENCES users(user_id), -- Should be Physiatrist
  prn_indication  TEXT, -- Required for PRN medications

  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Medication schedules (recurring templates)
CREATE TABLE medication_schedules (
  schedule_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  medication_id   UUID NOT NULL REFERENCES medications(medication_id) ON DELETE CASCADE,
  scheduled_time  TIME NOT NULL, -- e.g. '08:00', '20:00'
  day_of_week     INTEGER, -- NULL = every day, 0-6 for specific days
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Medication due instances (concrete occurrences)
CREATE TABLE medication_due_instances (
  instance_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  medication_id   UUID NOT NULL REFERENCES medications(medication_id),
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  schedule_id     UUID REFERENCES medication_schedules(schedule_id),
  due_at          TIMESTAMPTZ NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending', -- pending, administered, overdue, missed
  administered_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Medication administration records (eMAR — immutable)
CREATE TABLE medication_administrations (
  admin_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  medication_id   UUID NOT NULL REFERENCES medications(medication_id),
  instance_id     UUID REFERENCES medication_due_instances(instance_id),
  administered_by UUID NOT NULL REFERENCES users(user_id),

  status          medication_admin_status NOT NULL,
  administered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dose_given      TEXT, -- Actual dose if different from plan
  site            TEXT, -- Injection site if applicable

  -- Exception documentation
  exception_reason TEXT, -- Required for refused/held/missed/unavailable
  supervisor_notified BOOLEAN DEFAULT false,

  -- Correction chain
  corrects_admin_id UUID REFERENCES medication_administrations(admin_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,

  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only enforcement for medication administrations
CREATE TRIGGER med_admin_no_update
  BEFORE UPDATE OR DELETE ON medication_administrations
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

-- Indexes
CREATE INDEX idx_medications_patient ON medications(tenant_id, patient_id) WHERE is_active = true;
CREATE INDEX idx_medications_admission ON medications(admission_id) WHERE is_active = true;
CREATE INDEX idx_med_schedules_med ON medication_schedules(medication_id) WHERE is_active = true;
CREATE INDEX idx_med_due_patient ON medication_due_instances(tenant_id, patient_id, due_at)
  WHERE status = 'pending';
CREATE INDEX idx_med_due_overdue ON medication_due_instances(tenant_id, due_at)
  WHERE status IN ('pending', 'overdue');
CREATE INDEX idx_med_admin_patient ON medication_administrations(tenant_id, patient_id, administered_at DESC);
CREATE INDEX idx_med_admin_instance ON medication_administrations(instance_id);
