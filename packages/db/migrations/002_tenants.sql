-- ============================================================
-- Migration 002: Tenants Table
-- Each tenant = one SCI rehabilitation center.
-- Subdomain is the exclusive access method.
-- ============================================================

CREATE TABLE tenants (
  tenant_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 200),
  subdomain       TEXT NOT NULL UNIQUE CHECK (
    subdomain ~ '^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$'
    AND char_length(subdomain) BETWEEN 3 AND 63
  ),
  status          tenant_status NOT NULL DEFAULT 'provisioning',
  facility_type   facility_type NOT NULL,
  location        TEXT NOT NULL CHECK (char_length(location) BETWEEN 2 AND 500),
  timezone        TEXT NOT NULL DEFAULT 'UTC',
  phone           TEXT NOT NULL,
  max_beds        INTEGER NOT NULL DEFAULT 20 CHECK (max_beds BETWEEN 5 AND 200),
  max_users       INTEGER NOT NULL DEFAULT 50 CHECK (max_users >= 5),
  current_bed_count   INTEGER NOT NULL DEFAULT 0,
  current_user_count  INTEGER NOT NULL DEFAULT 0,
  settings        JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reserved subdomains that cannot be registered
CREATE TABLE reserved_subdomains (
  subdomain TEXT PRIMARY KEY
);

INSERT INTO reserved_subdomains (subdomain) VALUES
  ('www'), ('api'), ('app'), ('admin'), ('help'), ('docs'),
  ('status'), ('mail'), ('support'), ('billing'), ('dashboard'),
  ('login'), ('register'), ('signup'), ('auth'), ('oauth'),
  ('sso'), ('portal'), ('console'), ('manage'), ('account'),
  ('settings'), ('security'), ('privacy'), ('terms'), ('legal'),
  ('compliance'), ('hipaa'), ('baa'), ('audit'), ('reports'),
  ('analytics'), ('monitoring');

-- Index for subdomain lookups (tenant resolution on every request)
CREATE INDEX idx_tenants_subdomain ON tenants(subdomain);
CREATE INDEX idx_tenants_status ON tenants(status);
