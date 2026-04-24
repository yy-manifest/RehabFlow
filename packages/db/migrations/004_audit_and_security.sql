-- ============================================================
-- Migration 004: Audit Logs and Platform Security Events
-- Append-only. No UPDATE or DELETE permitted.
-- Audit write must succeed atomically with the action.
-- ============================================================

-- Tenant-scoped audit log — primary evidence trail
CREATE TABLE audit_logs (
  audit_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id),
  user_id         UUID REFERENCES users(user_id),
  action          TEXT NOT NULL, -- AuditAction enum value
  resource_type   TEXT,          -- e.g. 'patient', 'medication', 'program'
  resource_id     UUID,          -- ID of the affected resource
  patient_id      UUID,          -- Set when action involves a specific patient
  details         JSONB NOT NULL DEFAULT '{}', -- Action-specific context
  ip_address      INET,
  user_agent      TEXT,
  correlation_id  UUID,          -- Link related audit entries
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Platform-level security events (no tenant_id — cross-tenant or pre-tenant)
-- Per Multi-Tenancy FIX-C: replaces broken null-tenant audit pattern
CREATE TABLE platform_security_events (
  event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type      TEXT NOT NULL, -- e.g. CROSS_TENANT_ACCESS_ATTEMPT
  severity        TEXT NOT NULL DEFAULT 'medium', -- low, medium, high, critical
  source_ip       INET,
  user_agent      TEXT,
  attempted_tenant_id UUID, -- Which tenant was targeted (if applicable)
  attempted_user_id   UUID, -- Who attempted (if known)
  details         JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Break-glass events — per Emergency Workflow spec
CREATE TABLE break_glass_events (
  event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id),
  initiated_by    UUID NOT NULL REFERENCES users(user_id),
  break_glass_type break_glass_type NOT NULL,
  patient_id      UUID, -- Scoped to specific patient for clinical break-glass
  justification   TEXT NOT NULL,
  status          break_glass_status NOT NULL DEFAULT 'active',
  elevated_permissions JSONB NOT NULL DEFAULT '[]', -- What extra access was granted
  activated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,
  revoked_at      TIMESTAMPTZ,
  revoked_by      UUID REFERENCES users(user_id),
  reviewed_at     TIMESTAMPTZ,
  reviewed_by     UUID REFERENCES users(user_id),
  review_notes    TEXT,
  review_outcome  break_glass_status -- reviewed_appropriate/deficient/misuse
);

-- ============================================================
-- APPEND-ONLY ENFORCEMENT
-- These triggers prevent UPDATE and DELETE on audit tables.
-- This is a safety-critical requirement.
-- ============================================================

CREATE OR REPLACE FUNCTION prevent_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit records are immutable. UPDATE and DELETE are forbidden.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

CREATE TRIGGER platform_security_no_update
  BEFORE UPDATE OR DELETE ON platform_security_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

-- Break-glass events allow status updates (review workflow) but not deletion
CREATE OR REPLACE FUNCTION prevent_break_glass_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Break-glass records cannot be deleted.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER break_glass_no_delete
  BEFORE DELETE ON break_glass_events
  FOR EACH ROW EXECUTE FUNCTION prevent_break_glass_delete();

-- Performance indexes
CREATE INDEX idx_audit_tenant ON audit_logs(tenant_id);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_patient ON audit_logs(patient_id) WHERE patient_id IS NOT NULL;
CREATE INDEX idx_audit_created ON audit_logs(created_at);
CREATE INDEX idx_audit_correlation ON audit_logs(correlation_id) WHERE correlation_id IS NOT NULL;
CREATE INDEX idx_platform_events_type ON platform_security_events(event_type);
CREATE INDEX idx_platform_events_created ON platform_security_events(created_at);
CREATE INDEX idx_break_glass_tenant ON break_glass_events(tenant_id);
CREATE INDEX idx_break_glass_status ON break_glass_events(status) WHERE status = 'active';
