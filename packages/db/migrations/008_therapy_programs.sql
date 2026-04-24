-- ============================================================
-- Migration 008: Physiotherapy Programs, Exercises, Sessions
-- CRITICAL: physiatrist_id NOT NULL on approved programs (ADR-003, C-1)
-- State machine: draft → pending → approved/rejected/mod_requested/expired
-- ============================================================

-- Exercise library (tenant-specific)
CREATE TABLE exercise_library (
  exercise_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  description     TEXT,
  category        TEXT NOT NULL, -- 'strengthening', 'stretching', 'balance', 'transfer', etc.
  target_area     TEXT, -- 'upper_extremity', 'lower_extremity', 'core', 'respiratory'
  contraindications TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_by      UUID NOT NULL REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (tenant_id, name)
);

-- Physiotherapy programs
CREATE TABLE physiotherapy_programs (
  program_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),

  -- Program details
  program_name    TEXT NOT NULL,
  description     TEXT,
  goals           JSONB NOT NULL DEFAULT '[]',
  precautions     TEXT,
  frequency_per_week INTEGER NOT NULL DEFAULT 3 CHECK (frequency_per_week BETWEEN 1 AND 7),
  duration_weeks  INTEGER NOT NULL DEFAULT 4 CHECK (duration_weeks BETWEEN 1 AND 52),
  session_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (session_duration_minutes BETWEEN 15 AND 180),

  -- State machine
  status          program_status NOT NULL DEFAULT 'draft',

  -- Clinical authority
  created_by      UUID NOT NULL REFERENCES users(user_id), -- Physiotherapist
  physiatrist_id  UUID REFERENCES users(user_id), -- Set on approval

  -- Version tracking
  version         INTEGER NOT NULL DEFAULT 1,
  supersedes_program_id UUID REFERENCES physiotherapy_programs(program_id),

  -- Timestamps
  submitted_at    TIMESTAMPTZ,
  approved_at     TIMESTAMPTZ,
  rejected_at     TIMESTAMPTZ,
  discontinued_at TIMESTAMPTZ,
  expired_at      TIMESTAMPTZ,

  notes           TEXT,
  rejection_reason TEXT,
  modification_notes TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- CRITICAL: DB-enforced authority constraint
  -- Approved programs MUST have a physiatrist_id
  CONSTRAINT approved_requires_physiatrist CHECK (
    status != 'approved' OR physiatrist_id IS NOT NULL
  )
);

-- Program exercises (exercises assigned to a program)
CREATE TABLE program_exercises (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  program_id      UUID NOT NULL REFERENCES physiotherapy_programs(program_id) ON DELETE CASCADE,
  exercise_id     UUID NOT NULL REFERENCES exercise_library(exercise_id),
  sets            INTEGER DEFAULT 3,
  repetitions     INTEGER DEFAULT 10,
  hold_seconds    INTEGER,
  rest_seconds    INTEGER,
  resistance      TEXT,
  special_instructions TEXT,
  sequence_order  INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Program state transitions (immutable audit history)
CREATE TABLE program_state_transitions (
  transition_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  program_id      UUID NOT NULL REFERENCES physiotherapy_programs(program_id),
  from_status     program_status NOT NULL,
  to_status       program_status NOT NULL,
  transitioned_by UUID NOT NULL REFERENCES users(user_id),
  reason          TEXT, -- Required for rejection, modification_requested, discontinued
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only enforcement for state transitions
CREATE TRIGGER program_transitions_no_update
  BEFORE UPDATE OR DELETE ON program_state_transitions
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

-- Therapy sessions (scheduled from approved programs)
CREATE TABLE program_sessions (
  session_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),
  program_id      UUID REFERENCES physiotherapy_programs(program_id),
  assigned_physiotherapist UUID NOT NULL REFERENCES users(user_id),

  -- Schedule
  scheduled_start TIMESTAMPTZ NOT NULL,
  scheduled_end   TIMESTAMPTZ NOT NULL,
  actual_start    TIMESTAMPTZ,
  actual_end      TIMESTAMPTZ,

  session_type    session_type NOT NULL DEFAULT 'physiotherapy',
  status          session_status NOT NULL DEFAULT 'scheduled',

  -- Documentation
  completion_note TEXT,
  cancellation_reason TEXT,
  missed_reason   TEXT,
  progress_notes  TEXT,

  created_by      UUID NOT NULL REFERENCES users(user_id),
  last_updated_by UUID NOT NULL REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Prevent overlapping sessions for same patient
  CONSTRAINT no_overlapping_patient_sessions EXCLUDE USING gist (
    tenant_id WITH =,
    patient_id WITH =,
    tstzrange(scheduled_start, scheduled_end) WITH &&
  ) WHERE (status NOT IN ('cancelled', 'missed'))
);

-- Indexes
CREATE INDEX idx_exercises_tenant ON exercise_library(tenant_id) WHERE is_active = true;
CREATE INDEX idx_programs_patient ON physiotherapy_programs(tenant_id, patient_id);
CREATE INDEX idx_programs_status ON physiotherapy_programs(tenant_id, status);
CREATE INDEX idx_programs_pending ON physiotherapy_programs(status, submitted_at)
  WHERE status = 'pending_approval';
CREATE INDEX idx_program_exercises ON program_exercises(program_id);
CREATE INDEX idx_program_transitions ON program_state_transitions(program_id, created_at);
CREATE INDEX idx_sessions_patient ON program_sessions(tenant_id, patient_id, scheduled_start);
CREATE INDEX idx_sessions_therapist ON program_sessions(assigned_physiotherapist, scheduled_start)
  WHERE status = 'scheduled';
CREATE INDEX idx_sessions_status ON program_sessions(tenant_id, status, scheduled_start);
