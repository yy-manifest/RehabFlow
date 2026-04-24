# Deployment Guide — RehabFlow

## Architecture

```
┌────────────────────────────────────────────────────┐
│  Vercel CDN                                        │
│  *.rehabflow.app → Next.js frontend               │
│  Wildcard subdomain routing                        │
└──────────────────────┬─────────────────────────────┘
                       │ API calls
┌──────────────────────▼─────────────────────────────┐
│  Railway / Render                                  │
│  ┌─────────────┐  ┌──────────────┐                │
│  │  API Server  │  │   Worker     │                │
│  │  Express.js  │  │   BullMQ     │                │
│  │  Port 4000   │  │   3 queues   │                │
│  └──────┬───────┘  └──────┬───────┘                │
│         │                  │                        │
│  ┌──────▼──────────────────▼───────┐               │
│  │  PostgreSQL 15 (RLS enforced)   │               │
│  │  + Redis 7 (no PHI in payloads) │               │
│  └─────────────────────────────────┘               │
└────────────────────────────────────────────────────┘
```

## GitHub Environments

Configure these in **Settings → Environments**:

### `staging`
| Secret | Description |
|--------|-------------|
| `STAGING_DATABASE_URL` | PostgreSQL connection string |
| `STAGING_DEPLOY_TOKEN` | Railway/Render deploy token |
| `VERCEL_TOKEN` | Vercel deployment token |

### `production`
| Secret | Description |
|--------|-------------|
| `PRODUCTION_DATABASE_URL` | PostgreSQL connection string |
| `PRODUCTION_DEPLOY_TOKEN` | Railway/Render deploy token |
| `VERCEL_TOKEN` | Vercel deployment token |

**Production environment** should have:
- ✅ Required reviewers (at least 1 approver)
- ✅ Wait timer (optional — e.g., 5 minutes)
- ✅ Deployment branches restricted to `main`

## CI Pipeline (ci.yml)

```
Push/PR → Lint → ┬→ Unit Tests ─────────┬→ Build → ✅
                  └→ Integration Tests ──┘
                  └→ Security Audit ─────→ ✅
```

| Stage | Duration | Dependencies |
|-------|----------|-------------|
| Lint & Type Check | ~3 min | None |
| Unit Tests | ~2 min | Lint |
| Integration Tests | ~5 min | Lint + PostgreSQL + Redis |
| Build Verification | ~3 min | Unit + Integration |
| Security Audit | ~2 min | Lint |

## Deploy Pipeline (deploy.yml)

```
Push to main → CI Check → Build → Staging (auto) → Production (manual approval)
```

| Stage | Trigger | Gate |
|-------|---------|------|
| Build artifacts | CI passes | Automatic |
| Deploy to staging | Build passes | Automatic |
| Staging smoke test | Deploy completes | Automatic |
| Deploy to production | Staging passes | **Manual approval** |
| Production smoke test | Deploy completes | Automatic |

## Migration Safety (migration-check.yml)

Runs automatically when `packages/db/migrations/` changes in a PR:
- Applies all migrations to fresh database
- Verifies RLS on all tenant tables
- Verifies audit immutability triggers
- Verifies the physiatrist approval constraint
- Runs seed data
- Tests full reset cycle

## Deployment Checklist

### Before first deployment:
- [ ] PostgreSQL 15+ provisioned with BAA-signed provider
- [ ] Redis 7 provisioned with TLS (BAA-signed if handling identifiers)
- [ ] RS256 key pair generated and stored as environment secrets
- [ ] `AUTH_SECRET` generated (64+ random chars)
- [ ] `ENCRYPTION_KEY` generated (AES-256 key)
- [ ] Vercel project configured with wildcard domain
- [ ] DNS: `*.rehabflow.app` → Vercel
- [ ] DNS: `api.rehabflow.app` → Railway/Render
- [ ] GitHub Environments configured with secrets
- [ ] Production environment has required reviewers

### For each release:
- [ ] All CI checks pass (green)
- [ ] Migrations are backward-compatible
- [ ] Staging smoke test passes
- [ ] Manual approval for production
- [ ] Production health check passes
- [ ] Monitor error rates for 15 minutes post-deploy

## Rollback Procedure

1. **API/Worker**: Re-deploy previous version via Railway/Render dashboard
2. **Frontend**: Vercel auto-keeps previous deployments — instant rollback
3. **Database**: Migrations are forward-only. If a migration causes issues:
   - Fix forward with a new corrective migration
   - Never manually edit migration files after deployment
4. **Redis**: Queues are ephemeral — restart workers to clear
