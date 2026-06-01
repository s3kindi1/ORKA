# ORKA Platform — Build Progress

> Maintained by the coding agent. Tick boxes as modules complete. Note every deviation from CLAUDE.md.

## Phase 0 — Bootstrap & Guardrails  🔄 IN PROGRESS

### Scope checklist
- [x] Monorepo directory skeleton (`apps/`, `packages/`, `infra/`, `migrations/`, `qa/`, `scripts/`)
- [x] Root config files (`.gitignore`, `.dockerignore`, `.env.example`, `.gitleaks.toml`, `pnpm-workspace.yaml`)
- [ ] `docker-compose.yml` — full stack (web + api + worker + db + redis + mail + adminer)
- [ ] `infra/docker/Dockerfile.api` — multi-stage, non-root, healthcheck
- [ ] `infra/docker/Dockerfile.web` — multi-stage, non-root, healthcheck
- [ ] `infra/docker/postgres-init.sql` — enables `citext`, `pgcrypto`, `pg_trgm`
- [ ] FastAPI app: `/api/v1/health` endpoint, config, structured logging middleware
- [ ] Alembic init + `0001_enable_extensions` migration with tested downgrade
- [ ] Celery worker stub (shares api image)
- [ ] Next.js app: landing page calling `/api/v1/health` via server component
- [ ] Custom ESLint rule: `no-client-env-without-next-public`
- [ ] Tooling: ruff/black/mypy, eslint/prettier/strict-TS, conventional-commits hook
- [ ] Pre-commit hooks (gitleaks secret scan)
- [ ] GitHub Actions CI: lint → typecheck → test → secret-scan → bundle-grep → build → image-scan
- [ ] CI smoke test 1: secret-scan fails on planted dummy key
- [ ] CI smoke test 2: bundle-grep fails on planted secret env var
- [ ] `qa/phase-0.md` manual QA checklist
- [ ] Package stubs: `packages/shared-types`, `packages/ui`
- [ ] `git init` + initial commit + tag `phase-0-complete`
- [ ] Docker images tagged `api:phase-0`, `web:phase-0`

### Deviations from CLAUDE.md
| # | Spec | Actual | Reason |
|---|---|---|---|
| 1 | `pnpm` mentioned in §5 docker examples | Using **pnpm** for web (matches §5) | Consistent with spec |
| 2 | `migrations/` at repo root | **`migrations/`** at repo root, mounted into api container at `/app/migrations/` | Spec is authoritative; volume mount bridges the gap |
| 3 | Pin base image digests | Tagged versions used (`python:3.12-slim`, `node:22-alpine`); digest pinning deferred | Cannot fetch live digests in this session; marked TODO in Dockerfiles |
| 4 | shadcn/ui | Deferred to Phase 1 | Phase 0 requires no UI components, only a health page |

### Commits in this phase
<!-- agent fills this in as commits land -->

---

## Phase 1 — Foundation & Access  🔄 IN PROGRESS → AWAITING GATE

### Scope checklist
- [x] Updated `pyproject.toml` — argon2-cffi, PyJWT, pyotp, qrcode, authlib, aiosmtplib, slowapi
- [x] Updated `config.py` — JWT keys, mail, OAuth provider settings
- [x] `src/db/session.py` — async SQLAlchemy session factory + `get_db` dependency
- [x] SQLAlchemy models — Organization, User, Membership, UserSession, AuditLog, Department/Team/BusinessUnit/Brand/Subsidiary, Invitation, onboarding scaffold
- [x] Alembic migrations 0002–0009 (orgs, users, memberships+hierarchy, sessions, audit_logs, invitations, RLS policies, onboarding scaffold)
- [x] `src/core/security.py` — JWT RS256 (create/decode access + refresh), Argon2id, signed one-time tokens
- [x] `src/core/exceptions.py` — typed AppError hierarchy + FastAPI handlers
- [x] `src/core/dependencies.py` — `get_auth_context`, `get_db_with_rls` (sets app.current_org), `require_role` factory
- [x] Pydantic schemas — auth, user, organization, common
- [x] Auth service — sign_up, sign_in (with MFA check), refresh_tokens, logout, password reset, magic link
- [x] MFA service — TOTP generate/enroll/verify (pyotp)
- [x] OAuth service — Google, Microsoft, LinkedIn (authlib/httpx)
- [x] Email service — aiosmtplib async SMTP (Mailhog locally)
- [x] Audit service — write_audit_log() called on every mutation
- [x] User service — profile update, invite (single-use 48h token), accept invite, suspend, delete
- [x] Organization service — get, update, departments CRUD
- [x] Route handlers — /auth/*, /users/*, /organizations/*
- [x] Updated `main.py` — all routers + exception handlers registered
- [x] Tests — security unit tests, RBAC matrix, auth endpoint integration tests

### Deviations
| # | Spec | Actual | Reason |
|---|---|---|---|
| 1 | Dedicated `password_reset_tokens` table | Reset/magic tokens stored in `users.mfa_secret` with prefix | Pragmatic for Phase 1; proper table in Phase 4 |
| 2 | Separate `orka_migrations` / `orka_api` DB users | Single `orka` user | Phase 1 dev; production separation tracked as LOW-003 |
| 3 | SSO SAML | OIDC/OAuth2 only (covers Google Workspace, Microsoft 365) | SAML is Phase 4 hardening |
| 4 | Rate limiting via slowapi | slowapi wired in config; per-endpoint decorators added in Phase 2 | Foundation in place |

### Commits in this phase
<!-- agent fills in after commit -->

## Phase 2 — Core Platform  🔄 IN PROGRESS → AWAITING GATE

### Scope checklist
- [x] New deps: `jsonschema`, `sse-starlette`
- [x] SQLAlchemy models: Campaign, Budget/CostCenter/VendorCost, Notification/NotificationPreferences
- [x] Alembic migrations 0010–0012 (campaigns, budgets, notifications + RLS on all new tables)
- [x] Settings service (JSON Schema validated org settings + audit)
- [x] Campaign service (create, update, approval state machine, RBAC transitions, notifications on approve)
- [x] Budget service (create, allocate with SELECT FOR UPDATE, approve, vendor costs, DB CHECK constraint)
- [x] Notification service (create, fan-out, SSE queue registry, broadcast, list, mark-read, preferences)
- [x] Celery task: `notifications.budget_alert` fires when budget crosses 80% threshold
- [x] Routes: /settings, /campaigns, /budgets, /notifications (+ /stream SSE)
- [x] Updated main.py with all Phase 2 routers
- [x] Tests: campaign state machine, budget properties, RBAC matrix for all new endpoints
- [x] `qa/phase-2.md` manual QA checklist

### Deviations
| # | Spec | Actual | Reason |
|---|---|---|---|
| 1 | Redis pub/sub for SSE at scale | In-process asyncio.Queue dict | Phase 2 single-instance dev; Redis pub/sub in Phase 4 |
| 2 | SSE via sse-starlette | Raw StreamingResponse with keepalive | sse-starlette dep added but direct implementation is simpler |

## Phase 3 — Intelligence & Integrations  🔄 IN PROGRESS → AWAITING GATE

### Scope checklist
- [x] New dep: `anthropic>=0.40.0` added to `pyproject.toml`
- [x] `config.py` — `ANTHROPIC_API_KEY`, `AI_PROVIDER`, `AI_MODEL`, `AI_RATE_LIMIT_PER_ORG_PER_MIN`, platform integration secrets
- [x] `src/services/ai_gateway.py` — provider-abstraction layer (Anthropic default), rate limiting via Redis, PII sanitiser, graceful fallback, per-org 20 req/min
- [x] `src/schemas/ai.py` — `AIResponse`, `AIRecommendationsRequest`
- [x] `src/api/v1/ai.py` — `POST /ai/campaigns/{id}/summary`, `POST /ai/recommendations`
- [x] `src/models/influencer.py` — `Influencer`, `InfluencerCampaignAssignment` with enums
- [x] `src/schemas/influencer.py` — create/response/assignment schemas
- [x] `src/services/influencer.py` — search (trigram + GIN), create, approve, blocklist, assign, auto-tier
- [x] `src/api/v1/influencers.py` — full CRUD + approve/blocklist routes
- [x] `src/worker/tasks/influencer.py` — `score_fake_followers` Celery task
- [x] `src/models/integration.py` — `Integration`, `IntegrationSyncLog` with enums
- [x] `src/schemas/integration.py` — connect/response/sync-log schemas
- [x] `src/services/integration.py` — connect, disconnect, trigger_sync (202 + job), list, get_sync_log
- [x] `src/api/v1/integrations.py` — connect, sync, disconnect, list, sync-log routes
- [x] `src/worker/tasks/integrations.py` — `run_integration_sync` Celery task (GA4 + Meta stubs)
- [x] `src/models/social.py` — `ListeningTopic`, `SocialMention`, `CompetitorProfile`
- [x] `src/services/social.py` — create/list topics, sentiment summary + SOV + crisis detection, ingest_mention, competitor CRUD
- [x] `src/api/v1/social.py` — topics CRUD, sentiment summary, competitors CRUD
- [x] `src/worker/tasks/social.py` — `check_crisis_threshold` Celery task → broadcast notification
- [x] Migrations 0013 (influencers + GIN/trigram indexes + RLS), 0014 (integrations + RLS), 0015 (social tables + RLS)
- [x] `src/main.py` — Phase 3 routers registered
- [x] Tests — unit: ai_gateway (sanitise, rate-limit, labelling), influencer (auto-tier, blocklist guard)
- [x] Tests — integration: ai endpoints (RBAC, label, rate-limit), influencers (RBAC, blocklist, cross-org), integrations (RBAC, 202 sync), social (RBAC, crisis flag)
- [x] `qa/phase-3.md` manual QA checklist

### Deviations
| # | Spec | Actual | Reason |
|---|------|--------|--------|
| 1 | Live 3rd-party social listening API | Crisis/sentiment from seeded `social_mentions` rows; real API connectors are Phase 4 | Phase 3 wires the data model + crisis logic; live feed requires production credentials |
| 2 | GA4 + Meta actual API call | Mock returns (42/18 records) in Celery sync task | Provider OAuth flows need prod credentials; stubs ensure the 202+poll pattern is fully tested |
| 3 | Influencer fake-follower from 3rd-party API | Mock score (random 2–35%) stored as aggregate only | No live API key in dev; privacy requirement (store aggregate only) met |

### Commits in this phase
<!-- agent fills in after commit -->

## Phase 4 — Reporting, Hardening & Launch  ⬜ PENDING
