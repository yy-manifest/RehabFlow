-- ============================================================
-- Migration 010: Clinical Assessments and Report Runs
-- Assessments: ASIA, MAS, PSFS, FIM — Tier 2 constrained form.
-- Reports: every view/export is a PHI event.
-- ============================================================

-- Clinical assessments (structured capture + score storage)
CREATE TABLE clinical_assessments (
  assessment_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID NOT NULL REFERENCES admissions(admission_id),

  assessment_type TEXT NOT NULL, -- 'ASIA', 'MAS', 'PSFS', 'FIM', 'custom'
  version         INTEGER NOT NULL DEFAULT 1,

  -- Raw inputs and computed score
  raw_data        JSONB NOT NULL, -- Item-level responses/measurements
  computed_score  JSONB, -- Computed results (type-specific)
  total_score     NUMERIC, -- Summary numeric score where applicable
  scoring_version TEXT, -- Algorithm version used

  -- Clinical context
  purpose         TEXT, -- 'admission', 'progress', 'discharge', 'reassessment'
  clinical_notes  TEXT,

  -- Authority
  assessed_by     UUID NOT NULL REFERENCES users(user_id),
  reviewed_by     UUID REFERENCES users(user_id), -- Optional reviewer
  reviewed_at     TIMESTAMPTZ,

  -- Correction chain
  corrects_assessment_id UUID REFERENCES clinical_assessments(assessment_id),
  is_voided       BOOLEAN NOT NULL DEFAULT false,
  void_reason     TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Patient report runs — audit trail for report generation
CREATE TABLE patient_report_runs (
  report_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  generated_by    UUID NOT NULL REFERENCES users(user_id),

  report_type     TEXT NOT NULL, -- 'daily', 'weekly', 'monthly', 'custom_range', 'full_stay'
  date_range_start DATE NOT NULL,
  date_range_end  DATE NOT NULL,

  -- Output
  format          TEXT NOT NULL DEFAULT 'html', -- 'html', 'pdf'
  content_hash    TEXT, -- SHA-256 of rendered content for integrity
  was_exported    BOOLEAN NOT NULL DEFAULT false,
  exported_at     TIMESTAMPTZ,

  -- This is a PHI access event — automatically audit logged
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_assessments_patient ON clinical_assessments(tenant_id, patient_id, created_at DESC);
CREATE INDEX idx_assessments_type ON clinical_assessments(assessment_type, created_at DESC);
CREATE INDEX idx_assessments_admission ON clinical_assessments(admission_id);
CREATE INDEX idx_reports_patient ON patient_report_runs(tenant_id, patient_id);
CREATE INDEX idx_reports_user ON patient_report_runs(generated_by);
