-- ============================================================
-- Migration 009: Alerts, Tasks, Notification Deliveries
-- Alerts = surfaced conditions. Tasks = assigned work items.
-- Notifications = in-app delivery records.
-- ============================================================

-- Alerts — surfaced clinical conditions or workflow exceptions
CREATE TABLE alerts (
  alert_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES patients(patient_id),
  admission_id    UUID REFERENCES admissions(admission_id),

  alert_type      alert_type NOT NULL,
  priority        alert_priority NOT NULL,
  status          alert_status NOT NULL DEFAULT 'active',
  subcategory     TEXT, -- e.g. 'catheterization_overdue', 'uti_risk', 'autonomic_dysreflexia'

  -- Context
  title           TEXT NOT NULL,
  description     TEXT,
  source_log_type log_type, -- Which log type triggered this
  source_log_id   UUID, -- Specific log that triggered
  care_type       TEXT, -- 'catheterization', 'bowel_routine', etc.

  -- Escalation tracking
  escalation_level INTEGER NOT NULL DEFAULT 0, -- 0=initial, 1=overdue, 2=critical
  escalated_at    TIMESTAMPTZ,
  due_at          TIMESTAMPTZ, -- When the care was originally due

  -- Resolution
  acknowledged_by UUID REFERENCES users(user_id),
  acknowledged_at TIMESTAMPTZ,
  resolved_by     UUID REFERENCES users(user_id),
  resolved_at     TIMESTAMPTZ,
  resolution_notes TEXT,
  dismissed_by    UUID REFERENCES users(user_id),
  dismissed_at    TIMESTAMPTZ,
  dismiss_reason  TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tasks — actionable work items assigned to users/roles
CREATE TABLE tasks (
  task_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  patient_id      UUID REFERENCES patients(patient_id),
  admission_id    UUID REFERENCES admissions(admission_id),
  alert_id        UUID REFERENCES alerts(alert_id), -- Every alert should have linked tasks

  task_type       task_type NOT NULL,
  status          task_status NOT NULL DEFAULT 'pending',
  priority        alert_priority NOT NULL DEFAULT 'medium',

  title           TEXT NOT NULL,
  description     TEXT,

  -- Assignment
  assigned_to_user UUID REFERENCES users(user_id),
  assigned_to_role clinical_role, -- Role-based assignment (any user with this role)
  assigned_by     UUID REFERENCES users(user_id),

  -- Timing
  due_at          TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  completed_by    UUID REFERENCES users(user_id),
  completion_notes TEXT,

  -- Reassignment
  reassigned_from UUID REFERENCES users(user_id),
  reassigned_at   TIMESTAMPTZ,
  reassign_reason TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Notification deliveries — in-app only for MVP
CREATE TABLE notification_deliveries (
  notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES users(user_id),
  alert_id        UUID REFERENCES alerts(alert_id),
  task_id         UUID REFERENCES tasks(task_id),

  channel         notification_channel NOT NULL DEFAULT 'in_app',
  title           TEXT NOT NULL,
  body            TEXT,
  priority        alert_priority NOT NULL DEFAULT 'medium',

  -- Delivery status
  is_read         BOOLEAN NOT NULL DEFAULT false,
  read_at         TIMESTAMPTZ,
  is_dismissed    BOOLEAN NOT NULL DEFAULT false,
  dismissed_at    TIMESTAMPTZ,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Transactional outbox for safe async processing
CREATE TABLE outbox_events (
  event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
  event_type      TEXT NOT NULL,
  payload         JSONB NOT NULL, -- IDs only, no PHI
  processed       BOOLEAN NOT NULL DEFAULT false,
  processed_at    TIMESTAMPTZ,
  retry_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_alerts_tenant_patient ON alerts(tenant_id, patient_id);
CREATE INDEX idx_alerts_status ON alerts(tenant_id, status) WHERE status = 'active';
CREATE INDEX idx_alerts_priority ON alerts(tenant_id, priority, status);
CREATE INDEX idx_alerts_type ON alerts(alert_type);
CREATE INDEX idx_alerts_due ON alerts(due_at) WHERE status = 'active';
CREATE INDEX idx_tasks_tenant ON tasks(tenant_id);
CREATE INDEX idx_tasks_assigned_user ON tasks(assigned_to_user) WHERE status = 'pending';
CREATE INDEX idx_tasks_assigned_role ON tasks(tenant_id, assigned_to_role) WHERE status = 'pending';
CREATE INDEX idx_tasks_alert ON tasks(alert_id);
CREATE INDEX idx_tasks_status ON tasks(tenant_id, status);
CREATE INDEX idx_notifications_user ON notification_deliveries(recipient_user_id, is_read);
CREATE INDEX idx_notifications_unread ON notification_deliveries(recipient_user_id, created_at DESC)
  WHERE is_read = false;
CREATE INDEX idx_outbox_unprocessed ON outbox_events(created_at) WHERE processed = false;
