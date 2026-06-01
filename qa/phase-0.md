# Phase 0 Manual QA Checklist

> Run this checklist **against the Docker stack** before approving Phase 0.
> Check off each item only when the expected result is observed.
> The phase gate requires every item to pass.

## Prerequisites
```bash
# 1. Clone the repo (or pull latest)
# 2. Copy the env template
cp .env.example .env
# Fill in any local-only values (or leave defaults — they work for local dev)

# 3. Bring up the full stack
docker compose up --build
# Wait until all services report healthy (~60s on first run)
```

---

## 1. Stack comes up cleanly

| # | Action | Expected result | Pass |
|---|---|---|---|
| 1.1 | `docker compose ps` | All services show `healthy` or `running` | ☐ |
| 1.2 | Open browser → `http://localhost:3000` | ORKA landing page loads (no errors in browser console) | ☐ |
| 1.3 | Landing page shows API status | API Health card shows `status: ok` | ☐ |
| 1.4 | Adminer → `http://localhost:8080` (start with `--profile dev`) | DB connection succeeds with `orka / orka_local_dev` | ☐ |
| 1.5 | Mailhog → `http://localhost:8025` | Web UI loads | ☐ |

## 2. Health endpoint

| # | Action | Expected result | Pass |
|---|---|---|---|
| 2.1 | `curl http://localhost:8000/api/v1/health` | `{"status":"ok","version":"0.1.0","environment":"development"}` | ☐ |
| 2.2 | Response headers contain `X-Request-ID` | UUID present | ☐ |
| 2.3 | `curl http://localhost:3000/api/v1/health` (via Next.js proxy) | Same JSON response | ☐ |
| 2.4 | API docs → `http://localhost:8000/api/docs` | Swagger UI loads; `/api/v1/health` endpoint listed | ☐ |

## 3. Hot reload

| # | Action | Expected result | Pass |
|---|---|---|---|
| 3.1 | Edit `apps/web/app/page.tsx` — change `"ORKA Platform"` to `"ORKA ✓"` | Browser auto-refreshes; new text appears within ~3s | ☐ |
| 3.2 | Revert the change | Original text restored | ☐ |
| 3.3 | Edit `apps/api/src/services/health.py` — change version to `"0.1.1-test"` | `curl /health` returns updated version within ~3s | ☐ |
| 3.4 | Revert the change | Version restored to `"0.1.0"` | ☐ |

## 4. Automated tests pass inside containers

| # | Action | Expected result | Pass |
|---|---|---|---|
| 4.1 | `docker compose run --rm api pytest` | All tests PASS; coverage ≥ 80% on service layer | ☐ |
| 4.2 | `docker compose run --rm web pnpm test` | All vitest tests PASS | ☐ |

## 5. Database & migrations

| # | Action | Expected result | Pass |
|---|---|---|---|
| 5.1 | `docker compose exec api alembic -c migrations/alembic.ini current` | Shows revision `0001` (head) | ☐ |
| 5.2 | `docker compose exec api alembic -c migrations/alembic.ini downgrade base` | Downgrade runs without error | ☐ |
| 5.3 | `docker compose exec api alembic -c migrations/alembic.ini upgrade head` | Upgrade re-applies cleanly | ☐ |
| 5.4 | Via Adminer: check `SELECT * FROM pg_extension` | `citext`, `pgcrypto`, `pg_trgm` present | ☐ |

## 6. Secret safety

| # | Action | Expected result | Pass |
|---|---|---|---|
| 6.1 | `cat .gitignore \| grep "\.env"` | `.env` and `.env.*` are listed | ☐ |
| 6.2 | `git status` | `.env` does NOT appear (even if it exists locally) | ☐ |
| 6.3 | Inspect `apps/web/app/page.tsx` | No `NEXT_PUBLIC_` variables; no server secrets | ☐ |
| 6.4 | Inspect `apps/web/lib/api-client.ts` | Imports `server-only`; reads `API_INTERNAL_URL` (not `NEXT_PUBLIC_`) | ☐ |
| 6.5 | `grep -r "NEXT_PUBLIC_" apps/web/lib/` | No matches | ☐ |

## 7. Docker image integrity

| # | Action | Expected result | Pass |
|---|---|---|---|
| 7.1 | `docker compose exec api whoami` | Returns `appuser` (non-root) | ☐ |
| 7.2 | `docker compose exec web whoami` | Returns `nextjs` (non-root) | ☐ |

## 8. Exploratory / edge cases

| # | Action | Expected result | Pass |
|---|---|---|---|
| 8.1 | Stop the `api` container: `docker compose stop api` | Web page shows "Could not reach API" gracefully (no unhandled crash) | ☐ |
| 8.2 | Restart it: `docker compose start api` | Page recovers on next reload | ☐ |
| 8.3 | `curl http://localhost:8000/api/v1/nonexistent` | Returns JSON error (not HTML stack trace) | ☐ |

---

## Sign-off

| Reviewer | Date | Outcome |
|---|---|---|
| | | ☐ All items passed — Phase 0 approved |
| | | ☐ Items failed — see notes below |

**Notes / failures:**

<!-- Fill in any failed items and their resolution here -->
