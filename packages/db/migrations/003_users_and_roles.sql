-- ============================================================
-- Migration 003: Users, Roles, and MFA
-- One role per user per tenant. MFA mandatory for all roles.
-- Role changes invalidate active sessions immediately.
-- ============================================================

CREATE TABLE users (
  user_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  first_name      TEXT NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 100),
  last_name       TEXT NOT NULL CHECK (char_length(last_name) BETWEEN 1 AND 100),
  phone           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  mfa_enabled     BOOLEAN NOT NULL DEFAULT false,
  mfa_secret      TEXT,  -- Encrypted TOTP secret (otplib)
  mfa_backup_codes JSONB, -- Encrypted backup codes
  last_login_at   TIMESTAMPTZ,
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Email unique per tenant (same person can exist in multiple tenants)
  UNIQUE (tenant_id, email)
);

-- Role assignments — one role per user per tenant (ADR-003)
CREATE TABLE user_roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  role            clinical_role NOT NULL,
  assigned_by     UUID NOT NULL REFERENCES users(user_id),
  assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assignment_reason TEXT,

  -- One role per user per tenant
  UNIQUE (user_id, tenant_id)
);

-- Active sessions for invalidation on role change
CREATE TABLE user_sessions (
  session_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL, -- Hash of JWT for revocation
  ip_address      INET,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_revoked      BOOLEAN NOT NULL DEFAULT false,
  revoked_reason  TEXT
);

-- Performance indexes
CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_users_email ON users(tenant_id, email);
CREATE INDEX idx_users_active ON users(tenant_id, is_active);
CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_tenant ON user_roles(tenant_id);
CREATE INDEX idx_user_roles_role ON user_roles(role);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE INDEX idx_sessions_token ON user_sessions(token_hash);
CREATE INDEX idx_sessions_expiry ON user_sessions(expires_at) WHERE NOT is_revoked;

-- Helper function: get user role for RLS policies
CREATE OR REPLACE FUNCTION get_user_role(_user_id UUID, _tenant_id UUID)
RETURNS clinical_role
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM user_roles
  WHERE user_id = _user_id AND tenant_id = _tenant_id
  LIMIT 1;
$$;

-- Helper function: check if user has specific role
CREATE OR REPLACE FUNCTION has_role(_user_id UUID, _tenant_id UUID, _role clinical_role)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = _user_id
      AND tenant_id = _tenant_id
      AND role = _role
  );
$$;
