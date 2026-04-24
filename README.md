<p align="center">
  <h1 align="center">🏥 RehabFlow</h1>
  <p align="center">
    <strong>Multi-tenant, HIPAA-ready clinical workflow-enforcement platform<br/>for Spinal Cord Injury inpatient rehabilitation centers</strong>
  </p>
  <p align="center">
    <img src="https://img.shields.io/badge/TypeScript-strict-blue" alt="TypeScript Strict"/>
    <img src="https://img.shields.io/badge/PostgreSQL-15%2B%20with%20RLS-336791" alt="PostgreSQL"/>
    <img src="https://img.shields.io/badge/HIPAA-Ready-green" alt="HIPAA Ready"/>
    <img src="https://img.shields.io/badge/MFA-Mandatory-orange" alt="MFA"/>
    <img src="https://img.shields.io/badge/Tests-225%2B-brightgreen" alt="Tests"/>
  </p>
</p>

---

## What Is RehabFlow?

RehabFlow is **not** a generic EMR. It is a **workflow-enforcement engine** purpose-built for SCI inpatient rehabilitation, where timing, escalation, and clinical authority materially affect patient safety.

**Core promise:** No critical SCI care task is missed, delayed beyond safe thresholds, or executed without proper clinical authority.

### What It Enforces

| Capability | How |
|-----------|-----|
| **Interval-based care** | Catheterization, bowel routine, positioning, and vitals are timer-driven with automatic escalation |
| **Clinical authority** | Only Physiatrists can approve therapy programs, activate care, and authorize discharge — enforced at DB level |
| **Escalation hierarchy** | Nurse → Nurse Supervisor → Physiatrist with deterministic -15 / 0 / +30 / +60 minute timing |
| **Tenant isolation** | Complete data separation between rehabilitation centers via PostgreSQL Row-Level Security |
| **Audit trail** | Every PHI access, clinical decision, and security event is immutably logged |
| **SCI-specific detection** | Autonomic dysreflexia (BP ≥150 with injury ≥T6), UTI risk patterns, pressure injury alerts |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Vercel CDN                                                 │
│  {subdomain}.rehabflow.app → Next.js 14+ App Router        │
│  Wildcard subdomain routing · shadcn/ui · Tailwind          │
└───────────────────────────┬─────────────────────────────────┘
                            │ REST API + WebSocket
┌───────────────────────────▼─────────────────────────────────┐
│  Express.js API Server (Node.js 20+)                        │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Middleware Chain:                                       │ │
│  │ Tenant → Auth (RS256) → RBAC → RLS (SET LOCAL) → Audit│ │
│  └────────────────────────────────────────────────────────┘ │
│  13 route modules · 59 endpoints · 37 Zod-validated         │
│  7 domain engines · WebSocket notifications                 │
├─────────────────────────────────────────────────────────────┤
│  BullMQ Workers                                             │
│  Care evaluation (5m) · Approval timeout (15m) ·            │
│  Missed session detection (10m)                             │
├─────────────────────┬───────────────────────────────────────┤
│  PostgreSQL 15+     │  Redis 7                              │
│  36 tables          │  Job queues only                      │
│  33 RLS policies    │  NO PHI in payloads                   │
│  26 ENUM types      │  IDs + metadata only                  │
│  79 indexes         │                                       │
│  5 immutability     │                                       │
│  triggers           │                                       │
└─────────────────────┴───────────────────────────────────────┘
```

### Technology Stack (Non-Negotiable per ADR)

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend | Next.js 14+, TypeScript strict, shadcn/ui, Tailwind, TanStack Query | Proven healthcare-compatible stack |
| Backend | Node.js 20+, Express.js, TypeScript | BAA-eligible hosting, strong typing |
| Database | PostgreSQL 15+ with Row-Level Security | Native RLS, CHECK constraints, EXCLUDE constraints |
| Background | BullMQ + Redis | Reliable job processing, no PHI in payloads |
| Auth | NextAuth.js v5, RS256 JWT, otplib TOTP | Asymmetric signing, MFA for all roles |
| Real-time | WebSocket (ws) | Authenticated, tenant-scoped notifications |
| Validation | Zod | Shared schemas between frontend and backend |
| Monorepo | Turborepo + pnpm | Fast builds, workspace dependency management |

**Explicitly forbidden:** HS256, speakeasy, Supabase as backend, client-supplied `x-tenant-id` headers.

---

## Quick Start

### Prerequisites

- Node.js 20+ LTS
- pnpm 9+
- Docker Desktop (for PostgreSQL + Redis)
- Git

### Setup

```bash
# 1. Clone and install
git clone <repo-url> rehabflow
cd rehabflow
pnpm install

# 2. Start databases
docker compose up -d

# 3. Configure environment
cp .env.template .env.local

# 4. Generate RS256 key pair
mkdir -p keys
openssl genrsa -out keys/private.pem 2048
openssl rsa -in keys/private.pem -pubout -out keys/public.pem

# 5. Run database migrations (36 tables, 33 RLS policies)
pnpm db:migrate

# 6. Load synthetic test data (zero PHI)
pnpm db:seed

# 7. Start all services
pnpm dev
```

### Access

Open `http://cairo-rehab.localhost:3000` and sign in:

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Physiatrist | `dr.khalil@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Physiotherapist | `pt.sara@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Nurse | `nurse.fatima@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Nurse Supervisor | `ns.mariam@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Reception | `reception@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |

> **Note:** All users will be prompted to set up MFA (TOTP) on first login.

---

## Project Structure

```
rehabflow/
├── apps/
│   ├── api/          Express.js API — 13 route modules, 7 domain engines
│   ├── web/          Next.js frontend — 22 pages, 10 clinical components
│   └── worker/       BullMQ workers — 3 recurring job queues
│
├── packages/
│   ├── shared/       Enums, constants, Zod schemas — 197 exports
│   ├── db/           SQL migrations, seeds, scripts
│   └── config/       Shared TypeScript config
│
├── tests/            14 test files, ~225 test cases
├── docs/             Architecture decisions, deployment guide
└── .github/          CI/CD pipelines, Dependabot
```

---

## Six Immutable Clinical Roles

These roles are **non-negotiable** for the MVP. They encode real clinical accountability and escalation structure.

| Role | Authority | Access |
|------|-----------|--------|
| **Admin** | System configuration **only** | User management, tenant settings. **Cannot** access patient clinical data. |
| **Physiatrist** | Ultimate treatment authority | Approve therapy programs, activate admissions, authorize discharge, review all clinical data |
| **Physiotherapist** | Therapy execution only | Create/edit draft programs, execute sessions. **Cannot** activate programs without Physiatrist approval. |
| **Nurse** | High-frequency care execution | All 8 bedside log types, medication administration, vital signs, alert response |
| **Nurse Supervisor** | Shift clinical oversight | Escalation point, task reassignment, alert triage, break-glass initiation |
| **Reception** | Administrative coordination | Patient intake, room assignment, session scheduling. **No** access to sensitive clinical logs. |

### Escalation Hierarchy

```
Nurse → Nurse Supervisor → Physiatrist
```

| Timing | Level | Recipients |
|--------|-------|-----------|
| -15 min | Reminder | Assigned Nurse |
| 0 min | Due warning | Assigned Nurse |
| +30 min | Overdue | Nurse + Nurse Supervisor |
| +60 min | Critical | Nurse Supervisor + Physiatrist |

---

## Clinical Workflows

### 1. Admission → Active Monitored Care

```
Reception creates patient → assigns room → Nurse configures care intervals
→ Physiatrist reviews and activates → Care engine starts timer monitoring
```

The care engine calculates: `Next Due = Last occurred_at + Patient Interval`

### 2. Eight Core Bedside Logs

| Log Type | Interval | Alert Type |
|----------|----------|-----------|
| Catheterization | 3-6h (default 4h) | Interval + UTI risk + retention |
| Bowel Routine | 24-48h | Interval + constipation pattern |
| Vital Signs | 4-8h | Interval + **Autonomic Dysreflexia** |
| ADL / Positioning | 2-4h | Interval + pressure injury |
| Incontinence | Event-driven | Frequency pattern |
| Fluid Intake | Event-driven | Daily adequacy |
| Nutrition | Meal-based | Consecutive poor intake |
| Medication | Per schedule | Due/overdue/exception |

**UX target:** 3 taps max for common nurse actions. Quick-pick values. <200ms submission.

### 3. Physiotherapy Program Approval

```
                    ┌─ approved (Physiatrist sets physiatrist_id)
draft → pending ────┼─ rejected (reason required)
                    ├─ modification_requested → draft (loop)
                    └─ expired (48h timeout)
approved → discontinued
```

**DB enforced:** `CHECK (status != 'approved' OR physiatrist_id IS NOT NULL)`

### 4. Session Scheduling

- Only approved programs can generate sessions
- DB EXCLUDE constraint prevents overlapping patient sessions
- Application-level therapist conflict detection
- Bulk generation: distributes across weekdays for program duration
- Missed sessions auto-detected by worker (30-min grace) → alert + task

### 5. Discharge Cascade

Pre-discharge checklist (11 automated checks) → Physiatrist confirms → Atomic cascade:
- Alerts → expired
- Tasks → expired
- Programs → discontinued
- Sessions → cancelled
- Medications → discontinued
- Room → available
- Audit log → ADMISSION_DISCHARGED with full cascade counts

---

## Security & HIPAA Posture

RehabFlow implements a **HIPAA-ready architecture** — the technical safeguards and controls are in place, but formal HIPAA certification requires organizational, administrative, and physical safeguards beyond the scope of this codebase.

| Control | Implementation |
|---------|---------------|
| Encryption at rest | AES-256 (database-level + field-level for MFA secrets) |
| Encryption in transit | TLS 1.3 only |
| Authentication | RS256 JWT + mandatory TOTP MFA for all 6 roles |
| Session management | 15-minute idle timeout, sliding 5-minute refresh |
| Authorization | RBAC middleware + DB-level CHECK constraints + RLS |
| Tenant isolation | Subdomain-based identity, `SET LOCAL` per transaction, 33 RLS policies |
| Audit logging | Append-only (trigger-enforced), every PHI access, no silent overwrites |
| Break-glass | 60-min max, patient-scoped, step-up MFA, mandatory 72h post-review |
| Data minimization | No PHI in Redis, no PHI in app logs, synthetic-only test data |
| Session invalidation | Role change immediately invalidates active sessions |

---

## Testing

### Test Layers

| Layer | Files | Tests | Requires DB |
|-------|-------|-------|------------|
| Unit — Validation schemas | 1 | ~40 | No |
| Unit — Domain logic | 6 | 83 | No |
| Integration — Tenant isolation | 2 | 23 | **PostgreSQL** |
| Integration — Auth & RBAC | 1 | 20 | **PostgreSQL** |
| Integration — Clinical workflows | 3 | 24 | **PostgreSQL** |
| **Total** | **14** | **~225** | |

### Running Tests

```bash
# Unit tests (no database required)
pnpm test:unit
pnpm test:workflows

# Integration tests (requires PostgreSQL + migrations)
docker compose up -d
pnpm db:migrate
pnpm test:integration

# All tests
pnpm test:all

# With coverage report
pnpm test:coverage
```

### What the Tests Prove

- ✅ Tenant B sees **zero** data from Tenant A across all tables
- ✅ Audit logs **cannot** be updated or deleted (trigger-enforced)
- ✅ Physiotherapist **cannot** approve therapy programs
- ✅ Admin **cannot** access clinical data
- ✅ Reception **cannot** access sensitive bedside logs
- ✅ Approved programs **must** have `physiatrist_id` (DB CHECK)
- ✅ Overlapping patient sessions are **blocked** (DB EXCLUDE)
- ✅ Medication administration records are **immutable**
- ✅ Care engine timer calculation is **deterministic** using `occurred_at`
- ✅ Autonomic dysreflexia detection fires at BP ≥150 for injury ≥T6
- ✅ Discharge cascade atomically expires alerts, tasks, programs, sessions, meds

---

## CI/CD Pipeline

### Continuous Integration (every push/PR)

```
Lint & Type Check → Unit Tests ──────────────┐
                  → Integration Tests (PG+Redis) ├→ Build Verify → ✅
                  → Security Audit ──────────────┘
```

**Security audit checks:**
- HS256 usage (forbidden)
- speakeasy library (forbidden)
- Supabase references (forbidden)
- PHI/secret logging patterns
- `x-tenant-id` header trust (forbidden)
- RLS policy coverage (≥30 tables)
- Audit immutability trigger presence

### Deployment

```
Push to main → CI passes → Build artifacts → Staging (auto) → Production (manual approval)
```

Each stage runs database migrations **before** application deployment. Production requires explicit manual approval via GitHub Environments.

---

## API Overview

**59 endpoints** across 13 route modules, 37 with Zod schema validation.

| Domain | Endpoints | Key Operations |
|--------|-----------|---------------|
| Auth | 5 | Login, MFA setup/verify, refresh, logout |
| Patients | 3 | List (search), detail (with PHI audit), create |
| Admissions | 4 | Create, configure care, **activate** (Physiatrist), discharge |
| Rooms | 2 | List with occupancy, create (Admin) |
| Clinical Logs | 12 | 8 log types + timeline + summaries |
| Medications | 3 | Due list, create plan (Physiatrist), administer (Nurse) |
| Therapy | 5 | Programs CRUD, submit, **approve** (Physiatrist), reject |
| Sessions | 11 | List, schedule, bulk generate, start, complete, cancel, missed, reassign |
| Discharge | 3 | Pre-check (11 validations), execute cascade, summary |
| Alerts | 6 | List, acknowledge, resolve, dismiss, tasks, notifications |
| Reports | 4 | Patient JSON, printable HTML, export (PHI event), center analytics |
| Admin | 2 | User list, create user with role |

All mutation endpoints use Zod validation middleware. All sensitive actions generate immutable audit log entries within the same database transaction.

---

## Database Schema

**36 tables · 26 ENUM types · 79 indexes · 33 RLS policies · 5 immutability triggers**

Key design decisions:
- Patient ≠ Admission ≠ Room (separate entities, properly related)
- Clinical logs are **immutable** — corrections create linked records
- Audit logs have `BEFORE UPDATE OR DELETE` triggers that raise exceptions
- `SET LOCAL app.current_tenant_id` scopes every transaction (prevents pool leakage)
- Program approval requires `physiatrist_id IS NOT NULL` (CHECK constraint)
- Patient sessions have `EXCLUDE USING gist` to prevent time overlaps

---

## Seed Data

The seed provides one fully configured tenant with:
- **1 center:** Cairo SCI Rehabilitation Center (`cairo-rehab` subdomain)
- **6 users:** One per clinical role, all with password `RehabFlow2026!`
- **6 rooms:** 4 available, 2 occupied
- **2 patients:** C5 incomplete ASIA C + T4 complete ASIA A (with clinical profiles)
- **2 active admissions:** Both with activated care configurations
- **Sample logs:** Catheterization, vital signs, ADL care
- **1 pending program:** Weight-bearing training awaiting Physiatrist approval
- **1 active alert:** Overdue catheterization
- **Exercise library:** 4 SCI-specific exercises

All data is **synthetic** — zero PHI.

---

## Documentation

| Document | Purpose |
|----------|---------|
| `README.md` | This file — project overview |
| `docs/SOURCE_OF_TRUTH_PRECEDENCE.md` | How spec conflicts were resolved |
| `docs/ASSUMPTIONS_AND_CONFLICTS.md` | Design decisions and explicit deferrals |
| `docs/DEPLOYMENT.md` | Infrastructure, CI/CD, rollback procedures |
| `.env.template` | All required environment variables documented |

---

## What's Explicitly Deferred

Per the corrected MVP scope, these are **intentionally not built**:

- Predictive analytics / AI decision support
- Device / wearable integration
- Full Epic / Cerner bidirectional integration
- Patient / family portal
- Custom roles or permission builder
- Enterprise SSO
- Outpatient / telehealth workflows
- External notifications (SMS, email, push)
- Advanced pharmacy intelligence
- Benchmarking / executive BI

---

## Contributing

This is a clinical safety system. Before making changes:

1. **Read** `docs/SOURCE_OF_TRUTH_PRECEDENCE.md` — understand what governs what
2. **Never** weaken RLS policies, remove audit triggers, or bypass role checks
3. **Always** use `SET LOCAL` for tenant context — never set session-level variables
4. **Always** add Zod schemas for new endpoints — validate before processing
5. **Always** audit-log PHI access and clinical decisions in the same transaction
6. **Always** use synthetic data in tests — never real patient data
7. **Run** `pnpm test:all` before submitting any change

---

## License

Proprietary. All rights reserved.

---

<p align="center">
  <strong>RehabFlow</strong> — Because no critical SCI care task should be missed.
</p>
