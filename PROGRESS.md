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

## Phase 1 — Foundation & Access  ⬜ PENDING

## Phase 2 — Core Platform  ⬜ PENDING

## Phase 3 — Intelligence & Integrations  ⬜ PENDING

## Phase 4 — Reporting, Hardening & Launch  ⬜ PENDING
