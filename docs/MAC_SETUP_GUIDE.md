# RehabFlow — Complete Mac Setup Guide

> **This document walks you through every step to get RehabFlow running on your iMac — from zero to a fully functional local development environment.**

---

## Table of Contents

1. [Transfer the Project](#1-transfer-the-project)
2. [Install Prerequisites](#2-install-prerequisites)
3. [Start Databases](#3-start-databases)
4. [Configure Environment](#4-configure-environment)
5. [Install Dependencies](#5-install-dependencies)
6. [Generate Security Keys](#6-generate-security-keys)
7. [Run Database Migrations](#7-run-database-migrations)
8. [Load Seed Data](#8-load-seed-data)
9. [Start Development Servers](#9-start-development-servers)
10. [Access the Application](#10-access-the-application)
11. [Run the Test Suite](#11-run-the-test-suite)
12. [Daily Development Workflow](#12-daily-development-workflow)
13. [Common Issues & Fixes](#13-common-issues--fixes)
14. [Project Commands Reference](#14-project-commands-reference)
15. [Architecture Quick Reference](#15-architecture-quick-reference)
16. [What to Build Next](#16-what-to-build-next)

---

## 1. Transfer the Project

### Option A: Zip and transfer

On your Windows machine:
```powershell
cd C:\Users\yrahmo\Projects
# Right-click the rehabflow folder → "Compress to ZIP file"
# Transfer rehabflow.zip to your Mac via USB, AirDrop, or cloud drive
```

On your Mac:
```bash
# Unzip to your preferred location
mkdir -p ~/Projects
cd ~/Projects
unzip ~/Downloads/rehabflow.zip -d .
cd rehabflow
```

### Option B: Push to Git and clone

On your Windows machine:
```powershell
cd C:\Users\yrahmo\Projects\rehabflow
git init
git add -A
git commit -m "Initial RehabFlow MVP codebase"
git remote add origin <your-repo-url>
git push -u origin main
```

On your Mac:
```bash
mkdir -p ~/Projects
cd ~/Projects
git clone <your-repo-url> rehabflow
cd rehabflow
```

### Verify the transfer

```bash
cd ~/Projects/rehabflow
ls -la
# You should see:
#   apps/  packages/  tests/  docs/
#   package.json  turbo.json  docker-compose.yml
#   README.md  .env.template  .gitignore
```

Count the files to confirm everything arrived:
```bash
find . -type f | grep -v node_modules | grep -v .git | wc -l
# Expected: ~168 files
```

---

## 2. Install Prerequisites

### 2.1 Install Homebrew (Mac package manager)

If you don't already have Homebrew:
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

After installation, follow the terminal instructions to add Homebrew to your PATH. Usually:
```bash
# For Apple Silicon Macs (M1/M2/M3):
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
eval "$(/opt/homebrew/bin/brew shellenv)"

# For Intel Macs:
echo 'eval "$(/usr/local/bin/brew shellenv)"' >> ~/.zprofile
eval "$(/usr/local/bin/brew shellenv)"
```

Verify:
```bash
brew --version
# Should show: Homebrew 4.x.x
```

### 2.2 Install Node.js 20 LTS

```bash
brew install node@20
```

If you need to manage multiple Node versions, use `nvm` instead:
```bash
brew install nvm
mkdir ~/.nvm

# Add to your shell profile (~/.zshrc):
echo 'export NVM_DIR="$HOME/.nvm"' >> ~/.zshrc
echo '[ -s "/opt/homebrew/opt/nvm/nvm.sh" ] && \. "/opt/homebrew/opt/nvm/nvm.sh"' >> ~/.zshrc
source ~/.zshrc

nvm install 20
nvm use 20
nvm alias default 20
```

Verify:
```bash
node --version
# Expected: v20.x.x

npm --version
# Expected: 10.x.x
```

### 2.3 Install pnpm

```bash
npm install -g pnpm
```

Verify:
```bash
pnpm --version
# Expected: 9.x.x
```

### 2.4 Install Docker Desktop

Download from: https://www.docker.com/products/docker-desktop/

1. Download the **Mac** version (it auto-detects Intel vs Apple Silicon)
2. Open the `.dmg` file and drag Docker to Applications
3. Open Docker Desktop from Applications
4. Wait for the Docker engine to start (whale icon in menu bar stops animating)
5. Grant permissions when prompted

Verify:
```bash
    docker --version
# Expected: Docker version 2x.x.x

docker compose version
# Expected: Docker Compose version v2.x.x
```

### 2.5 Install Git (if not already present)

macOS usually includes Git, but verify:
```bash
git --version
# If not installed, macOS will prompt you to install Command Line Tools
# Or: brew install git
```

### 2.6 Install PostgreSQL client tools (for direct DB access)

```bash
brew install libpq
echo 'export PATH="/opt/homebrew/opt/libpq/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

This gives you `psql`, `pg_isready`, `pg_dump` for database management without running a full PostgreSQL server (Docker handles the server).

Verify:
```bash
psql --version
# Expected: psql (PostgreSQL) 15.x or 16.x
```

### 2.7 Install VS Code (recommended editor)

```bash
brew install --cask visual-studio-code
```

Then install these extensions (open VS Code, press `Cmd+Shift+X`):
- **ESLint** — `dbaeumer.vscode-eslint`
- **Prettier** — `esbenp.prettier-vscode`
- **Tailwind CSS IntelliSense** — `bradlc.vscode-tailwindcss`
- **PostgreSQL** — `ckolkman.vscode-postgres`
- **Thunder Client** — `rangav.vscode-thunder-client` (REST API testing)

### ✅ Prerequisite Checklist

Run this all-in-one check:
```bash
echo "=== RehabFlow Prerequisites ===" && \
node --version && \
pnpm --version && \
docker --version && \
docker compose version && \
git --version && \
psql --version && \
echo "=== All prerequisites installed ==="
```

You should see version numbers for all six tools with no errors.

---

## 3. Start Databases

RehabFlow uses Docker Compose to run PostgreSQL 15 and Redis 7 locally. This keeps your Mac clean — no native database installation needed.

### 3.1 Start the containers

```bash
cd ~/Projects/rehabflow
docker compose up -d
```

This creates:
- `rehabflow-postgres` on port **5432** (user: `rehabflow`, pass: `rehabflow_dev`, db: `rehabflow`)
- `rehabflow-redis` on port **6379**

### 3.2 Verify they're running

```bash
docker compose ps
```

Expected output:
```
NAME                  STATUS          PORTS
rehabflow-postgres    Up (healthy)    0.0.0.0:5432->5432/tcp
rehabflow-redis       Up (healthy)    0.0.0.0:6379->6379/tcp
```

Both should show `Up (healthy)`.

### 3.3 Test the database connection

```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow -c "SELECT version();"
```

You should see a PostgreSQL 15.x version string.

### 3.4 Install required PostgreSQL extension

The session scheduling system uses `btree_gist` for EXCLUDE constraints:

```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"
```

### Troubleshooting

If Docker containers won't start:
```bash
# Check if ports are in use
lsof -i :5432   # PostgreSQL
lsof -i :6379   # Redis

# If another PostgreSQL is running:
brew services stop postgresql   # if installed via brew
# Or kill the process using the port

# Full reset (WARNING: destroys data):
docker compose down -v
docker compose up -d
```

---

## 4. Configure Environment

### 4.1 Create your local environment file

```bash
cd ~/Projects/rehabflow
cp .env.template .env.local
```

### 4.2 Review the defaults

Open `.env.local` in your editor:
```bash
code .env.local   # or: nano .env.local
```

The defaults should work for local development. Verify these are set:

```env
# Database
DATABASE_URL=postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow

# Redis
REDIS_URL=redis://localhost:6379

# Auth (will be set in step 6)
JWT_PRIVATE_KEY_PATH=./keys/private.pem
JWT_PUBLIC_KEY_PATH=./keys/public.pem

# API
API_PORT=4000

# Environment
NODE_ENV=development
```

### 4.3 Generate a random AUTH_SECRET

```bash
# Generate a 64-character random string
openssl rand -hex 32
```

Copy the output and paste it as the `AUTH_SECRET` value in `.env.local`:
```env
AUTH_SECRET=<paste-the-64-char-hex-string-here>
```

### 4.4 Generate an ENCRYPTION_KEY

```bash
openssl rand -hex 32
```

Paste as `ENCRYPTION_KEY` in `.env.local`.

> ⚠️ **NEVER commit `.env.local`** — it's already in `.gitignore`.

---

## 5. Install Dependencies

### 5.1 Install all packages

```bash
cd ~/Projects/rehabflow
pnpm install
```

This installs dependencies for all workspaces:
- `apps/api` — Express server + all backend deps
- `apps/web` — Next.js + React + Tailwind
- `apps/worker` — BullMQ workers
- `packages/shared` — Zod + shared types
- `packages/db` — pg driver for migrations
- Root — Turbo, Jest, TypeScript

Expected output: packages installed with no errors. Warnings about peer deps are normal.

### 5.2 Verify the workspace structure

```bash
pnpm ls --depth 0
```

You should see all 6 workspace packages listed.

---

## 6. Generate Security Keys

RehabFlow uses **RS256** asymmetric JWT signing (not HS256 — HS256 is explicitly forbidden).

### 6.1 Generate the key pair

```bash
cd ~/Projects/rehabflow
mkdir -p keys
openssl genrsa -out keys/private.pem 2048
openssl rsa -in keys/private.pem -pubout -out keys/public.pem
```

### 6.2 Verify the keys

```bash
ls -la keys/
# Should show:
#   private.pem   ~1.7 KB
#   public.pem    ~450 bytes

# Test that the key is valid:
openssl rsa -in keys/private.pem -check -noout
# Expected: RSA key ok
```

> ⚠️ **NEVER commit the `keys/` directory** — it's already in `.gitignore`.

---

## 7. Run Database Migrations

This creates all 36 tables, 26 ENUM types, 79 indexes, 33 RLS policies, and 5 immutability triggers.

### 7.1 Run migrations

```bash
pnpm db:migrate
```

Expected output:
```
✅ Connected to PostgreSQL
🔄 Applying: 001_extensions_and_types.sql
✅ Applied: 001_extensions_and_types.sql
🔄 Applying: 002_tenants.sql
✅ Applied: 002_tenants.sql
...
🔄 Applying: 011_rls_policies.sql
✅ Applied: 011_rls_policies.sql

🎉 Migration complete. 11 new migration(s) applied. 11 total.
```

### 7.2 Verify the schema

```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow -c "\dt"
```

You should see 36+ tables listed (including `_migrations`).

Check RLS is enabled:
```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow -c "
  SELECT tablename, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public'
  ORDER BY tablename;
"
```

Most tables should show `t` (true) for `rowsecurity`.

### Troubleshooting

If migrations fail:
```bash
# Full reset: drop everything and re-migrate
pnpm db:reset
```

If you see `btree_gist` errors:
```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"
pnpm db:migrate
```

---

## 8. Load Seed Data

The seed provides a fully configured test environment with synthetic data (zero PHI).

### 8.1 Run the seed

```bash
pnpm db:seed
```

Expected output:
```
✅ Connected to PostgreSQL
🌱 Seeding: 001_synthetic_seed.sql
✅ Seeded: 001_synthetic_seed.sql

🎉 Seeding complete.
```

### 8.2 Verify the seed data

```bash
# Check tenant
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "SELECT name, subdomain, status FROM tenants;"

# Check users
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "SELECT u.first_name, u.last_name, ur.role FROM users u JOIN user_roles ur ON u.user_id = ur.user_id ORDER BY ur.role;"

# Check patients
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "SELECT first_name, last_name, mrn FROM patients;"

# Check rooms
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "SELECT room_name, status FROM rooms ORDER BY room_name;"
```

### What's seeded

| Data | Count | Details |
|------|-------|---------|
| Tenant | 1 | "Cairo SCI Rehabilitation Center" — subdomain: `cairo-rehab` |
| Users | 6 | One per role (Admin, Physiatrist, Physiotherapist, Nurse, Nurse Supervisor, Reception) |
| Rooms | 6 | 4 available, 2 occupied |
| Patients | 2 | C5 incomplete ASIA C + T4 complete ASIA A |
| Admissions | 2 | Both in `active_care` with configured intervals |
| Clinical logs | 5 | Catheterization, vital signs, ADL samples |
| Therapy program | 1 | Pending physiatrist approval |
| Exercises | 4 | Standing frame, slide-board, seated push-ups, respiratory |
| Alert | 1 | Overdue catheterization |

---

## 9. Start Development Servers

### 9.1 Start all services at once

```bash
pnpm dev
```

This uses Turborepo to start all three apps in parallel:
- **API** on `http://localhost:4000`
- **Web** on `http://localhost:3000`
- **Worker** processing background jobs

You'll see combined log output from all three services. Look for:
```
╔══════════════════════════════════════════════════╗
║  RehabFlow API Server                            ║
║  Port: 4000                                      ║
╚══════════════════════════════════════════════════╝

╔══════════════════════════════════════════════════╗
║  RehabFlow Background Worker                     ║
║  Care Evaluation:   every 5 min                  ║
╚══════════════════════════════════════════════════╝
```

### 9.2 Start services individually (for debugging)

If you want separate terminal windows per service:

**Terminal 1 — API:**
```bash
cd /Users/youssefyassin/Documents/rehabflow
pnpm --filter @rehabflow/api dev
```

**Terminal 2 — Web:**
```bash
cd /Users/youssefyassin/Documents/rehabflow
pnpm --filter @rehabflow/web dev
```

**Terminal 3 — Worker:**
```bash
cd /Users/youssefyassin/Documents/rehabflow
pnpm --filter @rehabflow/worker dev
```

### 9.3 Verify the API is running

```bash
curl http://localhost:4000/health
```

Expected:
```json
{"status":"healthy","service":"rehabflow-api","timestamp":"..."}
```

---

## 10. Access the Application

### 10.1 Configure local subdomain routing

RehabFlow uses subdomain-based multi-tenancy. For local development, you need to map `cairo-rehab.localhost` to your machine.

**macOS automatically routes `*.localhost` to `127.0.0.1`** — so this should work out of the box. If not, add to `/etc/hosts`:

```bash
sudo nano /etc/hosts
```

Add this line:
```
127.0.0.1  cairo-rehab.localhost
```

Save with `Ctrl+O`, exit with `Ctrl+X`.

### 10.2 Open the app

Open your browser to:
```
http://cairo-rehab.localhost:3000
```

You should see the RehabFlow login page.

### 10.3 Sign in

| Role | Email | Password |
|------|-------|----------|
| **Nurse** (recommended first) | `nurse.fatima@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Physiatrist | `dr.khalil@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Physiotherapist | `pt.sara@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Nurse Supervisor | `ns.mariam@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Reception | `reception@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |
| Admin | `admin@cairo-rehab.rehabflow.app` | `RehabFlow2026!` |

### 10.4 MFA Setup

On first login, you'll be prompted to set up MFA:
1. Download **Google Authenticator** or **Authy** on your phone
2. Scan the QR code displayed on screen
3. Enter the 6-digit code from the authenticator app
4. You're in!

> **Tip:** During development, if you want to skip MFA temporarily, you can set `mfa_enabled = true` and provide a known `mfa_secret` in the database for test users.

### 10.5 Explore each role

Sign out and sign in as different roles to see the role-aware UX:

| Role | What You'll See |
|------|----------------|
| **Nurse** | Bedside logs, due medications, care alerts, patient timeline |
| **Physiatrist** | Pending therapy approvals, admission activation, discharge authority |
| **Physiotherapist** | Draft programs, session schedule (cannot approve programs) |
| **Nurse Supervisor** | All nursing views + escalation inbox + break-glass access |
| **Reception** | Patient list, admission wizard, room availability (no clinical logs) |
| **Admin** | User management, center metrics (no clinical data access) |

---

## 11. Run the Test Suite

### 11.1 Unit tests (no database required)

```bash
# Validation schema tests
pnpm test:unit

# Domain logic tests (care engine, FSM, alerts, etc.)
pnpm test:workflows
```

### 11.2 Integration tests (requires PostgreSQL)

Make sure Docker containers are running:
```bash
docker compose ps  # Both should be "Up (healthy)"
```

Then:
```bash
pnpm test:integration
```

This runs:
- Tenant isolation (14 tests) — proves cross-tenant access is blocked
- Auth & RBAC (20 tests) — proves role authority boundaries
- Clinical workflows (15 tests) — full admission → logging → therapy → discharge
- Patient timeline (4 tests) — multi-type merge and pagination
- Session conflicts (5 tests) — DB EXCLUDE constraint verification

### 11.3 All tests at once

```bash
pnpm test:all
```

### 11.4 With coverage report

```bash
pnpm test:coverage
```

Coverage report is generated at `coverage/lcov-report/index.html`. Open in browser:
```bash
open coverage/lcov-report/index.html
```

### Expected results

```
Test Suites: 14 passed, 14 total
Tests:       ~225 passed, ~225 total
```

---

## 12. Daily Development Workflow

### Start your day

```bash
cd ~/Projects/rehabflow

# 1. Make sure databases are running
docker compose up -d

# 2. Pull latest changes (if using git)
git pull

# 3. Install any new dependencies
pnpm install

# 4. Run any new migrations
pnpm db:migrate

# 5. Start development
pnpm dev
```

### Making changes

The development servers use **hot reload**:
- **API** (`tsx watch`) — restarts on any `.ts` file change in `apps/api/src/`
- **Web** (`next dev`) — instant refresh on any `.tsx` file change in `apps/web/src/`
- **Worker** (`tsx watch`) — restarts on any change in `apps/worker/src/`

You don't need to restart anything after saving a file.

### Adding a new database migration

```bash
# 1. Create a new SQL file with the next number
touch packages/db/migrations/012_your_feature.sql

# 2. Write your SQL (tables, indexes, RLS policies, etc.)
code packages/db/migrations/012_your_feature.sql

# 3. Apply it
pnpm db:migrate

# 4. If you need to start fresh
pnpm db:reset   # WARNING: drops all data
```

### Running specific tests

```bash
# Single test file
npx jest tests/workflows/care-engine.test.ts

# Tests matching a pattern
npx jest --testPathPattern=discharge

# Watch mode (re-runs on file changes)
npx jest --watch
```

### End your day

```bash
# Stop dev servers: Ctrl+C in the terminal running pnpm dev

# Optionally stop Docker to save resources
docker compose stop

# Or leave it running — it's lightweight
```

---

## 13. Common Issues & Fixes

### "Port 3000 is already in use"

```bash
# Find what's using port 3000
lsof -i :3000

# Kill it
kill -9 <PID>

# Or use a different port
PORT=3001 pnpm --filter @rehabflow/web dev
```

### "Port 5432 is already in use" (PostgreSQL)

You may have a native PostgreSQL installation running:
```bash
# If installed via Homebrew
brew services stop postgresql

# If installed via Postgres.app
# → Open Postgres.app and click "Stop"

# Then restart Docker
docker compose up -d
```

### "Cannot find module '@rehabflow/shared'"

The shared package needs to be built first:
```bash
pnpm --filter @rehabflow/shared build
```

Or use `pnpm dev` which handles build order via Turborepo.

### "ECONNREFUSED localhost:5432"

Docker isn't running or the PostgreSQL container is down:
```bash
docker compose up -d
docker compose ps   # Check status
docker compose logs postgres   # Check for errors
```

### "btree_gist extension not found"

```bash
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow \
  -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"
```

### "RLS policy violation" during tests

Make sure you're setting tenant context before queries:
```sql
SET LOCAL app.current_tenant_id = 'your-tenant-uuid';
```

The test setup (`tests/integration/setup.ts`) does this automatically.

### "Migration already applied" error

If you see this, migrations are being tracked correctly — it skips already-applied ones. To force re-run:
```bash
pnpm db:reset   # Full drop + re-migrate + re-seed
```

### Docker using too much disk space

```bash
# Clean up unused containers/images
docker system prune -a

# Reset volumes (WARNING: destroys data)
docker compose down -v
docker compose up -d
pnpm db:migrate
pnpm db:seed
```

---

## 14. Project Commands Reference

### Development

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start all services (API + Web + Worker) |
| `pnpm build` | Build all packages for production |
| `pnpm --filter @rehabflow/api dev` | Start API server only |
| `pnpm --filter @rehabflow/web dev` | Start Next.js frontend only |
| `pnpm --filter @rehabflow/worker dev` | Start BullMQ workers only |

### Database

| Command | Description |
|---------|-------------|
| `pnpm db:migrate` | Apply pending migrations |
| `pnpm db:seed` | Load synthetic test data |
| `pnpm db:reset` | **Drop all** → re-migrate → re-seed |

### Docker

| Command | Description |
|---------|-------------|
| `docker compose up -d` | Start PostgreSQL + Redis |
| `docker compose stop` | Stop containers (data preserved) |
| `docker compose down` | Remove containers (data preserved in volumes) |
| `docker compose down -v` | Remove containers **+ data volumes** |
| `docker compose logs -f postgres` | Tail PostgreSQL logs |
| `docker compose logs -f redis` | Tail Redis logs |

### Testing

| Command | Description |
|---------|-------------|
| `pnpm test` | Run all tests |
| `pnpm test:unit` | Unit tests (no DB) |
| `pnpm test:workflows` | Domain logic tests (no DB) |
| `pnpm test:integration` | Integration tests (requires DB) |
| `pnpm test:all` | Everything with verbose output |
| `pnpm test:coverage` | All tests + coverage report |

### Direct Database Access

```bash
# Interactive psql session
psql postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow

# Useful psql commands inside the session:
\dt                    # List tables
\d table_name          # Describe a table
\di                    # List indexes
\df                    # List functions
SELECT * FROM tenants; # Query data
\q                     # Exit
```

---

## 15. Architecture Quick Reference

### Request Flow

```
Browser (cairo-rehab.localhost:3000)
  → Next.js middleware (subdomain extraction, header stripping)
  → React page (TanStack Query fetches data)
  → API call to localhost:4000

Express API (localhost:4000)
  → Helmet (security headers)
  → CORS
  → Tenant middleware (subdomain → DB lookup → tenant context)
  → Auth middleware (RS256 JWT verify → MFA check → cross-tenant validation)
  → RLS middleware (BEGIN → SET LOCAL app.current_tenant_id → dedicated DB client)
  → Zod validation middleware (schema → 400 with details on failure)
  → Route handler (business logic → audit log → response)
  → COMMIT (audit + data in same transaction)
  → Client release (back to pool)
```

### Key Files to Know

| File | What It Does |
|------|-------------|
| `apps/api/src/server.ts` | API entry point, route mounting |
| `apps/api/src/middleware/tenant.ts` | Subdomain → tenant, never trusts headers |
| `apps/api/src/middleware/rls.ts` | Per-request DB client with SET LOCAL |
| `apps/api/src/middleware/validate.ts` | Zod schema enforcement |
| `apps/api/src/domain/care-engine.ts` | Interval calculation + AD detection |
| `apps/api/src/domain/program-fsm.ts` | Therapy approval state machine |
| `apps/web/src/middleware.ts` | Next.js subdomain extraction |
| `apps/web/src/hooks/use-auth.ts` | Client-side auth state + idle timeout |
| `apps/web/src/lib/api-client.ts` | Typed API client with all endpoints |
| `packages/shared/src/validation/` | All 63 Zod schemas |
| `packages/db/migrations/` | Complete database schema |

### Database Conventions

- Every tenant-scoped table has `tenant_id UUID NOT NULL`
- All clinical logs have `occurred_at` (for timers) and `documented_at` (for audit)
- Corrections create new rows with `corrects_log_id` pointing to the original
- Voided records have `is_voided = true` and `void_reason`
- Audit logs have triggers that prevent UPDATE and DELETE

---

## 16. What to Build Next

Once the app is running, here's the recommended order for continuing development:

### Immediate (wire up existing code)

1. **Connect bedside log forms to patient context** — replace `TODO_PATIENT_ID` in the global `/logs` page with a patient search/select component
2. **Wire WebSocket notifications into care engine** — call `notifyUser()` / `notifyRole()` when alerts are created in log routes
3. **Build the medication due-instance generator** — BullMQ job that creates `medication_due_instances` from `medication_schedules` each day
4. **Complete the session refresh endpoint** — implement JWT refresh with sliding window in `POST /auth/refresh`

### Short-term (expand existing features)

5. **Add patient search component** — reusable combobox that searches patients by name/MRN for use in log forms, admission wizard, etc.
6. **Build the FIM item-level entry UI** — expand the assessment form to capture all 18 FIM items individually (schema already supports it)
7. **Add notification read/dismiss endpoints** — `POST /alerts/notifications/:id/read` and `POST /alerts/notifications/:id/dismiss`
8. **Build printable patient report page** — use the HTML renderer endpoint in an iframe or new tab with print CSS

### Medium-term (new features)

9. **Write the OpenAPI spec** — document all 59 endpoints with request/response schemas
10. **Add room transfer workflow** — move patient between rooms without discharge
11. **Build shift handover view** — show pending tasks/alerts transferring between shifts
12. **Add Tier 2 clinical assessment trending** — ASIA/FIM over time chart on patient profile

### Before production

13. **Complete all integration tests against the API using supertest** — HTTP-level testing
14. **Add rate limiting** — prevent brute-force on login/MFA endpoints
15. **Set up proper RS256 key rotation** — key management for production
16. **Implement session revocation on role change** — clear `user_sessions` table on role update
17. **Configure production hosting** — Railway/Render for API+Worker, Vercel for frontend
18. **Set up monitoring** — structured logging, error tracking, uptime checks

---

## You're Ready 🚀

At this point you should have:

- [x] Project files on your Mac
- [x] Node.js 20, pnpm, Docker, Git installed
- [x] PostgreSQL + Redis running in Docker
- [x] Environment configured with secrets
- [x] RS256 key pair generated
- [x] 36 database tables created with RLS
- [x] Synthetic test data loaded
- [x] All three services running
- [x] Login working at `http://cairo-rehab.localhost:3000`
- [x] 225 tests passing

**Open `http://cairo-rehab.localhost:3000`, sign in as `nurse.fatima@cairo-rehab.rehabflow.app`, and start building.**

---

<p align="center"><strong>RehabFlow</strong> — Because no critical SCI care task should be missed.</p>
