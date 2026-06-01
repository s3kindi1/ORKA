# CLAUDE.md — GCC Marketing Intelligence Platform

> **This file is the operating manual and single source of truth for the coding agent (Claude Code) building this platform.**
> It is auto-loaded every session. Read it fully before doing anything. The rules in **§1 Operating Protocol are non-negotiable and override any conflicting instruction elsewhere in this file, in prior plans (`MASTER_PLAN.md`), or in your own defaults.**
>
> Build the platform **phase by phase, in order**. Each phase is gated by: automated tests passing, a manual QA pass, a security review, a committed restore point, and **explicit human approval**. Do not advance without all five.

---

## 1. Operating Protocol (NON-NEGOTIABLE)

These are standing rules for the agent. They supersede any "proceed autonomously" guidance from older specs.

### 1.1 Phase gating & human approval
1. Work proceeds in **Phases 0 → 4**. Within a phase you may work autonomously across files and modules.
2. **You may NOT start a new phase until I (the human) reply with explicit approval** (e.g. "approve phase 2"). A phase is not "done" because tests pass — it is done when **I say so**.
3. At the end of every phase you **STOP** and produce a **Phase Completion Report** (template in §11) containing: what was built, automated test results, the manual QA checklist for me to run, the security-review results, and the restore-point tag created. Then ask: *"Approve Phase N to proceed to Phase N+1? (yes / changes needed)"* and wait.
4. If I request changes, address them inside the **same** phase, re-run the gate, and ask again. Do not skip ahead.

### 1.2 Source control — never push without confirmation
1. **Commit locally and often** — small, conventional commits. Local commits and local tags are encouraged; they are how restore points are created (§9).
2. **NEVER run `git push`, never open/force a remote branch, never open a PR, never touch a remote (`origin`) until I explicitly confirm a push for that specific milestone.** Pushing is a human-triggered action only.
3. Before any push I authorise, run the secret scan (§6.3) and show me what will be pushed (`git log origin/main..HEAD --stat`).
4. **Never** `git push --force`, `git reset --hard` on shared history, or rewrite pushed history. Never delete remote branches.

### 1.3 Restore points (every phase is recoverable — see §9 for the runbook)
1. End each phase with a **clean local commit + annotated git tag**: `phase-<n>-complete` (e.g. `phase-1-complete`).
2. **Before any destructive DB change** (migration that drops/renames/alters columns, data backfills, deletes): take a `pg_dump` snapshot into `./backups/`, confirm the Alembic revision has a **tested `downgrade()`**, and only then apply.
3. Tag the Docker images you build per phase (`api:phase-1`, `web:phase-1`) so an earlier known-good build can be run instantly.
4. **Ask before any destructive operation** (dropping tables/columns, deleting data, truncating, destructive migrations). Default to non-destructive, additive migrations.

### 1.4 Docker-first
1. The entire stack must run locally with a single command: **`docker compose up`**. "Works on my machine" is not acceptable — if it isn't in Docker, it isn't done (§5).
2. All services (web, api, worker, postgres, redis, mail) run as containers. Tests run inside containers too, so CI and local are identical.

### 1.5 Security review after every phase
1. Every phase ends with the **Security Review Checklist (§10)** executed and recorded in the Phase Completion Report. A phase cannot pass its gate with an open **High/Critical** finding.
2. Security is a **gate at every phase**, not a final week.

### 1.6 Secrets & frontend safety (the #1 leak vector — treat as critical)
1. **No secret, API key, token, connection string, or server env var may ever reach the browser.** In Next.js, the browser only receives variables prefixed `NEXT_PUBLIC_` — therefore **nothing sensitive may ever carry that prefix**, and client components/bundles must never import server-only modules. Full rules in §6.3.
2. The frontend never calls third-party APIs with a secret. The browser talks only to **our** backend; the backend holds the keys (Secret Manager in prod, gitignored `.env` locally).
3. CI and a local pre-commit hook run a secret scanner and **fail** on any detected secret. A test greps the built client bundle for secret patterns and fails the build if any are found (§6.3, §8).
4. Never log secrets, tokens, or PII. Error responses never echo secrets or stack traces to clients.

### 1.7 Engineering quality
1. Tests are written **as you build**, not after. Every acceptance criterion maps to **≥1 automated test** and appears in the **manual QA checklist** where it is user-observable (§8).
2. No business logic in route handlers — service layer only. Follow the algorithmic/performance standards in §6.4.
3. Keep a running **`PROGRESS.md`** at repo root: after each module tick its box, note deviations, and link the commit.

---

## 2. Product summary

A multi-tenant enterprise SaaS platform for marketing intelligence in the GCC region. It unifies campaign management, budgeting, AI-driven insight, social and competitor intelligence, and reporting into one workspace for marketing teams, agencies, and brand owners.

**Primary users:** Marketing Manager, Brand Manager, Campaign Manager, Analyst, Finance, Org Admin.

**Definition of "done" for the MVP:** a user can sign up, authenticate (OAuth + MFA), belong to an organisation with roles, create and approve a campaign, allocate and track its budget, receive in-app notifications, see at least one AI insight and one social-intel signal, connect at least two integrations, and export a report — all in a deployed production environment with tested backups.

---

## 3. Technology stack (authoritative — do not substitute without noting in `PROGRESS.md`)

| Layer | Technology | Notes |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript (strict) | React Server Components where sensible |
| UI | Tailwind CSS + shadcn/ui | Design tokens in `tailwind.config` |
| State/data fetching | TanStack Query | Server state; avoid global stores unless needed |
| Backend | FastAPI + Python 3.12 | Async endpoints; Pydantic v2 models |
| ORM | SQLAlchemy 2.0 (async) + Alembic | Migrations versioned in repo; every migration has a tested `downgrade()` |
| Database | PostgreSQL 16 | Row-Level Security enabled |
| Cache / queues | Redis | Sessions, rate limits, Celery broker |
| Background jobs | Celery (or FastAPI background tasks for light work) | Anything > ~200ms or external → Celery |
| Analytics store | BigQuery | Event + metrics warehouse |
| AI gateway | Provider-abstraction layer | See §13 (M-AI) |
| Auth | JWT (RS256) + OAuth2 + SSO (SAML/OIDC) | 15-min access, 7-day refresh |
| Hosting | Google Cloud Run | Containerised services |
| Object storage | Google Cloud Storage | Assets, exports (signed URLs only) |
| Secrets | Google Secret Manager (prod) / gitignored `.env` (local) | No secrets in code or committed files — ever |
| CI/CD | GitHub Actions → Cloud Run | Lint, typecheck, test, secret-scan, image-scan, build; deploy only on confirmed release |
| Observability | Cloud Logging + Cloud Monitoring | Structured JSON logs; no PII/secrets in logs |
| Containerisation | Docker + docker-compose | Whole stack runs via `docker compose up` |

### Repository structure (monorepo)

```
/apps
  /web              # Next.js frontend
  /api              # FastAPI backend
  /worker           # Celery workers (can share /api image)
/packages
  /shared-types     # Shared TS types (generated from OpenAPI)
  /ui               # Shared UI components
/infra
  /terraform        # GCP infra as code
  /docker           # Dockerfiles (web, api, worker)
/migrations         # Alembic migrations (each with tested downgrade)
/backups            # pg_dump snapshots taken before destructive changes (gitignored)
/qa                 # Manual QA checklists per phase (markdown)
docker-compose.yml  # Local full-stack dev (web, api, worker, postgres, redis, mail)
.env.example        # Placeholder names ONLY — never real values
.gitignore          # Must include .env, /backups, build artifacts
PROGRESS.md         # Running build log (agent maintains)
CLAUDE.md           # This file
```

---

## 4. Cross-cutting conventions (apply to every module)

### 4.1 API conventions
- Base path: `/api/v1`. All endpoints return JSON.
- Error envelope: `{ "error": { "code": "...", "message": "...", "details": {} } }`. Never leak stack traces or secrets to clients.
- Pagination: cursor-based, `?limit=&cursor=`. Default 25, max 100. **Every list query is bounded** (always a `LIMIT`).
- All list endpoints support documented filtering via query params.
- Auth header `Authorization: Bearer <jwt>` on every endpoint except sign-up / sign-in / password reset.
- FastAPI auto-generates the **OpenAPI 3.1** spec; the shared TS types are generated from it (do not hand-write client types).

### 4.2 Security baselines (every module inherits these)
- Valid JWT (RS256, 15-min access + 7-day refresh) on all non-public endpoints.
- Every mutation writes to `audit_logs`: `entity_type, entity_id, action, actor_id, org_id, timestamp, before, after`.
- Every JSONB config field is validated against a JSON Schema before persistence (prevents injection via config).
- All exports delivered via **signed URLs (10-min expiry)** — never from a public bucket.
- All third-party API keys live in Secret Manager; rotated quarterly.
- **Row-Level Security** at the PostgreSQL layer for every table with an `org_id` column.
- Rate limiting via Redis: sensible per-endpoint defaults (e.g. 120 req/min/org for search).
- Passwords: **Argon2id**. Never log PII or tokens. Security headers + strict CSP on the web app.

### 4.3 Secrets & frontend-safety standard (CRITICAL — expanded from §1.6)
This is the rule set that guarantees **no key/secret/env ever surfaces in the frontend.**

**Boundary rules**
- The browser receives **only** variables prefixed `NEXT_PUBLIC_`. Therefore: secrets, API keys, DB URLs, service-account JSON, JWT signing keys, and third-party tokens **must never** be prefixed `NEXT_PUBLIC_` and must never be referenced in client components.
- Client components (`"use client"`) must not import server-only code. Put server-only secrets behind `server-only` import guards and read them only in route handlers / server actions / RSC server code.
- The frontend **never** calls a third-party API directly with a credential. It calls our backend; the backend injects the secret server-side.

**Storage**
- Local: secrets in a **gitignored** `.env`. Commit only `.env.example` with **placeholder names, no values**.
- Prod: **Google Secret Manager**; injected at runtime, never baked into images or committed.
- `.gitignore` must list `.env`, `.env.*` (except `.env.example`), and `/backups`.

**Automated enforcement (must exist and pass)**
- **Pre-commit hook** + **CI step** run a secret scanner (e.g. gitleaks / trufflehog). Any hit **fails** the commit/build.
- A test/CI step builds the web app and **greps the client bundle** (`.next/static`) for secret patterns (high-entropy strings, `PRIVATE`, `SECRET`, known key prefixes). Any match **fails** the build.
- CI fails if any env var read in client code is not `NEXT_PUBLIC_`-prefixed (lint rule).
- Logs are scrubbed: a logging middleware redacts `authorization`, `password`, `token`, `secret`, `set-cookie`, and known PII fields.

### 4.4 Algorithmic & performance standards (NEW)
Write code that meets the acceptance-criteria latencies by design, not by luck.

- **State the complexity** of any non-trivial algorithm in a docstring; prefer the lowest practical Big-O. No accidental O(n²) over request-sized data.
- **No N+1 queries.** Use eager loading / `selectinload` / explicit joins / batched `IN` queries. Add an integration test that asserts query counts on list endpoints.
- **Index every** foreign key and every column used in `WHERE`, `ORDER BY`, or `JOIN`. For text search at scale (e.g. influencer search **AC-INF-01: < 1s over 100k rows**) use a GIN/trigram index or a dedicated search path — do not `ILIKE` scan.
- **Cache** expensive reads in Redis with explicit TTL **and** explicit invalidation on write. Dashboard widgets (**AC-DSH-02: < 2s**) read pre-aggregated/cached data, not raw scans.
- **Idempotency:** mutating endpoints that can be retried accept an `Idempotency-Key`; replays return the original result, not a duplicate.
- **Offload** anything slow or external (fake-follower scoring, exports, syncs) to Celery; return `202` + a job/status resource. Never block a request thread on a third-party call.
- **Bounded everything:** pagination on every list; streaming/chunking for large exports; backpressure on SSE; debounce/throttle expensive client triggers.
- **Set-based SQL**, not row-by-row loops, for bulk operations. Use DB constraints (uniqueness, FK, checks) as the source of truth, not application-only checks.
- **Concurrency safety:** use transactions and appropriate locking for budget allocation / approval flows so two requests can't both "spend" the same remaining budget.

### 4.5 Coding conventions
- Backend: `ruff` + `black` + `mypy` (strict). Frontend: `eslint` + `prettier` + **strict TS**.
- **Conventional Commits.** One module per feature branch. Feature-flag incomplete work.
- Every endpoint has: a Pydantic request/response model, a service-layer function, and tests.
- **No business logic in route handlers** — it lives in the service layer.

### 4.6 Roles (RBAC) — base set
`super_admin` (platform), `org_admin`, `manager`, `analyst`, `finance`, `viewer`.
Permissions are checked in a **central dependency**; never inline ad-hoc role checks.

---

## 5. Local environment — Docker-first (NEW)

**Hard requirement:** `git clone` → `cp .env.example .env` (fill local placeholders) → `docker compose up` brings up the full stack. No host-installed Postgres/Redis/Python/Node assumptions.

`docker-compose.yml` services:
- `web` — Next.js (dev server with hot reload; prod build verified separately).
- `api` — FastAPI (uvicorn, `--reload` in dev) with a healthcheck on `/api/v1/health`.
- `worker` — Celery worker (shares the api image).
- `db` — `postgres:16` with a named volume; init script enables required extensions (`citext`, `pgcrypto`, `pg_trgm`).
- `redis` — `redis:7`.
- `mail` — Mailhog (or equivalent) so emails/invites are testable locally without sending real mail.
- *(optional)* `adminer` for DB inspection in dev only.

Docker standards:
- **Multi-stage** Dockerfiles (builder → slim runtime). **Pin** base image digests. Run as a **non-root** user. Add `HEALTHCHECK`s. Maintain `.dockerignore` (exclude `.env`, `.git`, `node_modules`, `.next`, `__pycache__`, `/backups`).
- Production images are built **in CI**, scanned (e.g. Trivy), and **pushed/deployed only on a confirmed release** (per §1.2).
- Tag images per phase (`api:phase-1`, `web:phase-1`) as part of each restore point (§9).
- Tests run inside containers (`docker compose run --rm api pytest`, `docker compose run --rm web pnpm test`) so local == CI.

---

## 6. Multi-tenancy & data isolation

- Every tenant-owned row has `org_id UUID NOT NULL REFERENCES organizations(id)`.
- Enable Postgres RLS on those tables; policy: `org_id = current_setting('app.current_org')::uuid`.
- The API sets `app.current_org` per request from the authenticated user's active org.
- Cross-org reads return **empty sets**, never errors that leak existence.
- `super_admin` bypass is **explicit and audited**.
- **Every phase's security review re-verifies isolation** with an automated cross-org test (Org A cannot read/receive Org B data).

---

## 7. Testing strategy — automated **and** manual at every phase (NEW)

Both layers are mandatory before a phase gate. Automated tests prove it works repeatably; the manual checklist is **your** human verification before you approve.

### 7.1 Automated (runs in CI and via `docker compose`)
- **Unit** — service-layer logic, pure functions, algorithms (assert complexity-sensitive behaviour where relevant).
- **Integration** — API + real Postgres (in a container) with RLS active; assert query counts (no N+1); assert tenant isolation.
- **Contract** — responses validate against the generated OpenAPI 3.1 schema.
- **E2E** — Playwright for the phase's critical user flows.
- **Security** — authZ matrix per role, cross-org isolation, secret-scan, client-bundle secret grep, rate-limit behaviour.
- **Performance smoke** — assert the phase's latency ACs (e.g. search < 1s, widget < 2s) against seeded volume.
- **Coverage gate:** service layer ≥ 80%; every acceptance criterion has ≥1 mapped test (traceability table in the phase report).

### 7.2 Manual (a written checklist I execute by hand)
- Each phase ships a `/qa/phase-<n>.md` checklist: numbered click-through steps with **expected result** and **pass/fail** boxes, covering every user-observable acceptance criterion plus exploratory edge cases.
- I run it against the Docker stack. **A phase does not pass its gate until the automated suite is green AND I have ticked the manual checklist AND the security review is clean AND the restore point is tagged AND I have approved.**

---

## 8. Restore points & rollback runbook (NEW)

**Creating a restore point (end of every phase):**
1. Ensure working tree clean, all tests green.
2. Commit: `chore(release): phase <n> complete`.
3. Annotated tag: `git tag -a phase-<n>-complete -m "..."` (local only; not pushed unless I confirm).
4. Tag Docker images: `api:phase-<n>`, `web:phase-<n>`.
5. Record the current Alembic head revision in the phase report.

**Before any destructive DB change:**
1. `pg_dump` → `./backups/<timestamp>-pre-<change>.sql`.
2. Verify the migration's `downgrade()` is implemented and tested (apply → downgrade → re-apply in a throwaway container).
3. Ask me to confirm the destructive change before applying it.

**Rolling back a phase (procedure):**
1. **Code:** `git checkout phase-<n-1>-complete` (or `git revert` the offending commits — prefer revert over reset once anything is shared).
2. **Schema:** `alembic downgrade <previous-head>`; if data was destroyed, restore from the matching `./backups/*.sql`.
3. **Runtime:** redeploy / run the previous tagged images (`api:phase-<n-1>`, `web:phase-<n-1>`).
4. Verify with that phase's `/qa` checklist, then note the rollback in `PROGRESS.md`.

---

## 9. Security Review Checklist (run at every phase gate — NEW)

Record results in the Phase Completion Report. **No High/Critical may remain open to pass the gate.**

- [ ] AuthN correct: protected endpoints reject missing/expired/invalid JWT.
- [ ] AuthZ correct: role matrix enforced centrally; no inline ad-hoc checks; least privilege.
- [ ] **Tenant isolation:** automated cross-org test green (Org A cannot read/receive Org B data); `super_admin` bypass audited.
- [ ] **Secrets:** secret scanner clean (history + working tree); **client bundle grep finds no secrets**; no secret carries `NEXT_PUBLIC_`; `.env` gitignored; only `.env.example` committed.
- [ ] **Frontend exposure:** no server-only module imported into client code; frontend makes no direct third-party calls with credentials.
- [ ] Input validation: Pydantic models + JSON-Schema validation on all JSONB config.
- [ ] Output safety: error envelope leaks no stack traces/secrets; logs scrubbed of PII/tokens.
- [ ] Audit logging present for every mutation in this phase (before/after, actor, org, time).
- [ ] Rate limits present on new endpoints; SSE/auth endpoints drop on token expiry.
- [ ] Storage: no public buckets; exports via signed URLs (10-min).
- [ ] Dependencies: `pip`/`npm` audit + image scan (Trivy) — no High/Critical.
- [ ] Migrations: additive/non-destructive, or backed by a snapshot + tested downgrade.

---

## 10. Build phases (build in this order; each ends at a gate)

Workstreams **within** a phase run in parallel; phases are separated by the §1 gate (tests → manual QA → security review → restore point → **my approval**).

> **Team/timeline note (senior):** the original 8-week timeline assumed ~7 people. The approval-gated, manually-verified, Docker-first workflow you've asked for is the right way to ship safely, but it is **slower in calendar time** for a small team. Treat the week numbers below as relative sequencing, not commitments; **Phases 0–2 are the realistic MVP** and Phases 3–4 can be a fast-follow if capacity is tight.

### Phase 0 — Bootstrap & Guardrails  *(first restore point, before any feature)*
**Objective:** the repo, the full Docker stack, CI, and all safety rails exist and prove themselves on a trivial endpoint.

**Scope**
- Monorepo skeleton (§3). `docker-compose.yml` brings up web + api + worker + db + redis + mail (§5). Multi-stage Dockerfiles, non-root, healthchecks, `.dockerignore`.
- FastAPI app with `/api/v1/health`; Next.js app with a landing page calling `/health` through the backend.
- Postgres extensions enabled; Alembic initialised; one trivial migration **with a working downgrade**.
- Tooling: ruff/black/mypy, eslint/prettier/strict-TS, pre-commit hooks (incl. **secret scanner**), Conventional Commits.
- CI (GitHub Actions): lint → typecheck → test → **secret-scan** → **client-bundle secret grep** → build images → image scan. **No deploy step is wired to auto-run** (deploys are human-confirmed).
- `.env.example` (placeholders only), `.gitignore` (incl. `.env`, `/backups`), `PROGRESS.md`, `/qa/phase-0.md`.

**Docker deliverables:** `docker compose up` runs the whole stack; `docker compose run --rm api pytest` and `... web test` run green inside containers.

**Automated tests:** health endpoints; CI pipeline green; secret-scan and bundle-grep prove they **fail** on a planted dummy secret (then remove it).

**Manual QA (`/qa/phase-0.md`):** clone → copy env → `docker compose up` → web loads → health returns OK → hot reload works → CI is green on a draft commit.

**Security review:** §10 checklist (focus: secret scanning works end-to-end, `.env` ignored, no secrets in image layers).

**Restore point:** tag `phase-0-complete`; images `api:phase-0`, `web:phase-0`.

**➜ STOP. Phase Completion Report. Await my approval.**

### Phase 1 — Foundation & Access  (≈ Weeks 1–2)
**Objective:** tenants sign in securely; RBAC and RLS are real and tested.

**Scope**
- **Auth & Access:** sign up, sign in, forgot/reset password, magic link, Google/Microsoft/LinkedIn OAuth, MFA (enroll + enforce), session & device management, login history, SSO (SAML/OIDC), RBAC, permissions matrix.
- **User Management:** profile, avatar, job title, department, teams, invite users (single-use, expiring links), suspend/delete, audit logs.
- **Organization Management:** multi-tenant orgs, departments, business units, brands, subsidiaries.
- **Onboarding scaffolding:** create the `onboarding_checklists` / progress tables now (full UX lands in Phase 4 — §13 M2).

**Exit criteria (become tests + QA):** sign up + ≥1 OAuth provider works; MFA enrolls and is enforced; a user belongs to an org with a role and RBAC blocks unauthorised actions; **RLS verified — Org A cannot read Org B**; CI is green.

**Automated tests:** auth flows (incl. MFA + refresh rotation), RBAC matrix per role, **cross-org RLS isolation**, session revocation on logout/expiry, invite expiry/single-use.

**Manual QA (`/qa/phase-1.md`):** full sign-up → OAuth → MFA enroll → login challenge → invite a teammate → second user logs in and is correctly scoped → attempt a forbidden action (blocked) → attempt to view another org's data (empty).

**Security review:** §10 (focus: token handling, MFA enforcement, Argon2id, RLS, invite-link hygiene, no secrets to client).

**Restore point:** tag `phase-1-complete`; images `api/web:phase-1`. (Take a pre-migration `pg_dump` if any later change is destructive.)

**➜ STOP. Report. Await my approval.**

### Phase 2 — Core Platform  (≈ Weeks 3–4)
**Objective:** the day-to-day working surface — settings, campaigns, budgets, real-time notifications.

**Scope**
- **Settings:** general, branding, theme, language, timezone, notifications, email prefs, security settings, API keys, integrations config, billing settings.
- **Campaign Management:** creation, approval, assets, timeline, budget link, reports.
- **Budget Module:** allocation, approval, tracking, cost centers, vendor costs, forecasting. *(Use transactional locking so concurrent allocations can't overspend — §6.4.)*
- **Notification Centre (§13 M3):** in-app bell, feed, preferences, real-time via SSE (30s polling fallback), broadcasts.

**Exit criteria (become tests + QA):** create campaign → submit → approver approves; budget allocated and tracked vs actuals with overspend warning; org settings persist and apply; real-time in-app notification appears **< 3s** of a triggering event.

**Automated tests:** campaign approval state machine; budget over-allocation blocked + concurrency-safe; settings persistence; notification fan-out + SSE delivery + cross-org isolation; budget-80% alert fires.

**Manual QA (`/qa/phase-2.md`):** create + approve a campaign; allocate budget and push it past a threshold (warning appears); change branding/timezone (applies); trigger a notification and watch the bell update live; toggle a notification category off (suppressed).

**Security review:** §10 (focus: approval authZ + audit, SSE auth drop on expiry, no PII in notification body, budget concurrency, settings injection via JSONB schema validation).

**Restore point:** tag `phase-2-complete`; images `api/web:phase-2`.

**➜ STOP. Report. Await my approval.** *(End of realistic MVP for a small team.)*

### Phase 3 — Intelligence & Integrations  (≈ Weeks 5–6)
**Objective:** the differentiating value — AI, social/competitor intel, live external data.

**Scope**
- **AI Layer (§13 M-AI):** summaries, recommendations, report writer, chat assistant, forecasting, trend detection — behind a provider-abstraction gateway; key in Secret Manager only.
- **Social Intelligence:** social listening, sentiment, topic detection, crisis detection, share of voice, **influencer intelligence (§13 M1)**.
- **Competitor Intelligence:** profiles, campaign monitoring, benchmarking, market positioning.
- **Integrations:** GA4, Google Ads, Meta Ads, LinkedIn Ads, TikTok Ads, X, YouTube, CRM, ERP, webhook system. *(Secrets server-side; frontend never holds provider tokens — §6.3.)*

**Exit criteria (become tests + QA):** ≥2 integrations (e.g. GA4 + Meta) pull live data into a campaign; AI generates a campaign summary + ≥1 recommendation (labelled AI-generated, with confidence); social listening surfaces sentiment + share-of-voice for a tracked brand.

**Automated tests:** integration auth + sync jobs (mocked providers in CI); AI gateway request/label/confidence handling + rate limits; influencer search **< 1s over 100k seeded rows** (index-backed); sync accuracy within stated tolerances; cross-org isolation on all new tables.

**Manual QA (`/qa/phase-3.md`):** connect two integrations; confirm data lands on a campaign; generate an AI summary (check the "AI-generated" label); run an influencer search and a side-by-side compare; verify a crisis-sentiment notification reaches the bell.

**Security review:** §10 (focus: third-party token storage in Secret Manager, **no provider key in the client**, AI prompt/PII handling, signed-URL exports, rate limits on AI/search, audit on blocklist/approval).

**Restore point:** tag `phase-3-complete`; images `api/web:phase-3`.

**➜ STOP. Report. Await my approval.**

### Phase 4 — Reporting, Hardening & Launch  (≈ Weeks 7–8)
**Objective:** make it shippable — reporting, dashboards, onboarding, production infra, full hardening.

**Scope**
- **Reporting:** PDF / PPT / Excel export, scheduled reports, **custom dashboards (§13 M4)**.
- **Onboarding (§13 M2):** setup wizard, checklist widget, coach marks, demo data (labelled, excluded from analytics).
- **Media Planning (§13 M5):** media plans, channel mix, flights, Gantt, vendor exports.
- **DevOps:** staging + production on Cloud Run, CI/CD (deploy step is **human-confirmed**), **automated backups + a tested restore**, DR, monitoring, structured logging.
- **Hardening:** encryption at rest/in transit, complete audit trails, SOC2/ISO27001 *readiness*, a penetration-test pass.

**Exit criteria (become tests + QA):** users export PDF/PPT/Excel and build a custom dashboard; security review passes with audit trails complete and data encrypted; production provisioned with **automated backups and a successfully tested restore**; onboarding guides a new user; pilot org soft-launch completed.

**Automated tests:** export rendering (PDF pixel-accurate, PNG ≥2×, Excel one sheet per channel); dashboard widget data accuracy + auto-refresh; onboarding persistence; **backup → restore** verified in a disposable environment; full regression suite green.

**Manual QA (`/qa/phase-4.md`):** build and export a dashboard; run the onboarding wizard end-to-end (incl. skip + resume); generate each export format; rehearse a restore-from-backup; walk a fresh pilot user through first-run.

**Security review:** §10 **plus** the pen-test findings triaged (no High/Critical open); encryption verified; production secrets confirmed only in Secret Manager; final client-bundle secret grep clean.

**Restore point:** tag `phase-4-complete` / `v1.0.0-rc`; images `api/web:phase-4`.

**➜ STOP. Final report. Await my explicit approval before any production deploy or push.**

---

## 11. Phase Completion Report — template (emit at every gate)

```
## Phase <n> Completion Report

### Built
- <module/feature> — <commit hash> — <notes / deviations>

### Automated tests
- Suites run: unit / integration / contract / e2e / security / perf
- Result: <pass/fail counts>  Coverage (service layer): <%>
- Acceptance-criteria traceability:
  | AC ID | Test(s) | Status |
- Perf ACs: <e.g. influencer search 0.7s @100k — PASS>
- No-N+1 checks: <result>

### Manual QA
- Checklist: /qa/phase-<n>.md  (please run and tick)

### Security review (§10)
- Findings: <none / list with severity + fix>
- Secret scan: clean  | Client-bundle grep: clean | RLS cross-org: PASS

### Restore point
- Git tag: phase-<n>-complete  | Alembic head: <rev>
- Images: api:phase-<n>, web:phase-<n>
- Backups taken: <files, if any destructive change>

### Decision requested
Approve Phase <n> to proceed to Phase <n+1>?  (yes / changes needed)
Push to GitHub now?  (no by default — confirm explicitly to push)
```

---

## 12. Core data model (foundational tables every module depends on)

Gap/feature-module tables are defined in §13.

### organizations
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(255) | NOT NULL |
| slug | VARCHAR(128) | UNIQUE NOT NULL |
| plan | ENUM | free \| pro \| enterprise |
| settings | JSONB | branding, theme, language, timezone (JSON-Schema validated) |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### users
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| email | CITEXT | UNIQUE NOT NULL |
| password_hash | TEXT | NULLABLE (OAuth-only users); Argon2id |
| full_name | VARCHAR(255) | |
| avatar_url | TEXT | |
| job_title | VARCHAR(128) | |
| mfa_enabled | BOOLEAN | DEFAULT false |
| mfa_secret | TEXT | encrypted |
| status | ENUM | active \| suspended \| deleted |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### memberships (user ↔ org with role)
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK → users |
| org_id | UUID | FK → organizations |
| role | ENUM | super_admin \| org_admin \| manager \| analyst \| finance \| viewer |
| department_id | UUID | FK → departments, NULLABLE |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### teams, departments, business_units, brands, subsidiaries
Tenant-scoped hierarchy tables, each with `id, org_id, name, parent_id (nullable), created_at`.

### sessions
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| user_id | UUID | FK → users |
| refresh_token_hash | TEXT | NOT NULL |
| device_info | JSONB | UA, IP (hashed), platform |
| expires_at | TIMESTAMPTZ | NOT NULL |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### audit_logs
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| org_id | UUID | FK → organizations |
| actor_id | UUID | FK → users |
| entity_type | VARCHAR(64) | NOT NULL |
| entity_id | UUID | |
| action | VARCHAR(64) | create \| update \| delete \| approve \| etc. |
| before | JSONB | |
| after | JSONB | |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### campaigns
| Column | Type | Constraints |
|---|---|---|
| id | UUID | PK |
| org_id | UUID | FK → organizations |
| name | VARCHAR(255) | NOT NULL |
| status | ENUM | draft \| pending_approval \| approved \| live \| completed |
| objective | TEXT | |
| start_date | DATE | |
| end_date | DATE | |
| budget_total | DECIMAL(14,2) | |
| created_by | UUID | FK → users |
| approved_by | UUID | FK → users, NULLABLE |
| created_at | TIMESTAMPTZ | DEFAULT now() |

### budgets / cost_centers / vendor_costs
Tenant-scoped financial tables linked to `campaign_id`; track allocated vs actual, with approval status and forecasting fields. **Allocation/approval paths are transaction-safe (§6.4).**

---

## 13. Module catalog (detailed specs)

Build each in the phase indicated. Each module inherits §4 conventions, §6 RLS, §7 testing, §9 security review.

### §M-AI. AI Layer  (Phase 3)
Provider-abstraction gateway over the LLM. Features: campaign summaries, recommendations, report writer, chat assistant, forecasting, trend detection. **Rules:** provider key in Secret Manager only; the browser never calls the provider; every AI output is labelled "AI-generated" with a confidence indicator; per-org rate limit (e.g. 20 req/min); prompts must not leak PII or secrets; responses validated/parsed safely. Tests: gateway request/label/limit handling, graceful provider-failure fallback, isolation.

### §M1. Influencer Intelligence  (Phase 3)
Discovery, tracking, and performance analytics for influencer marketing.

**User stories** — search by niche/followers/engagement/region (Must); full profile with audience demographics + fake-follower score (Must); add to campaign + track deliverables/deadlines/status (Must); measure reach/impressions/clicks/conversions per campaign (Must); side-by-side compare on ER/CPE/overlap (Should); approved-list + blocklist at org level (Should); AI-recommended influencers (Could); log fees + payment status reconciled against budget (Should).

**Data model**
- **influencers**: `id PK, org_id FK, handle, platform ENUM(instagram|tiktok|youtube|twitter|snapchat), full_name, profile_url, bio, follower_count BIGINT, avg_engagement_rate DECIMAL(5,2), fake_follower_score DECIMAL(5,2), audience_geo_top3 JSONB, audience_age_split JSONB, niche_tags TEXT[], tier ENUM(nano|micro|macro|mega), status ENUM(approved|pending|blocked), created_at, updated_at`. *(Trigram/GIN index for search.)*
- **influencer_campaign_assignments**: `id PK, campaign_id FK, influencer_id FK, agreed_fee DECIMAL(12,2), currency CHAR(3), deliverables JSONB (array of {type,due_date,status}), payment_status ENUM(unpaid|partial|paid), performance_snapshot JSONB, assigned_at`.

**API** — `GET /influencers` (search/filter), `GET /influencers/:id`, `POST /influencers`, `PATCH /influencers/:id`, `GET /influencers/:id/performance`, `POST /campaigns/:cid/influencers`, `PATCH /campaigns/:cid/influencers/:iid`, `GET /campaigns/:cid/influencers`, `GET /influencers/recommendations?campaign_id=`, `POST /influencers/:id/blocklist`.

**UI** — Discovery (filter sidebar + 3-col card grid), Profile (fake-follower gauge, tabs Overview/Audience/History/Financials), Campaign Influencer Tracker (assignment table with deliverable progress + totals).

**Acceptance criteria** — search < 1s for ≤100k records; fake-follower score within 30s via background job; deliverable change notifies Campaign Manager < 60s; synced metrics within ±2%; blocked influencer addable nowhere in the org; fees flow to budget with overspend alert; profile PDF export < 5s; Org A's influencers never visible to Org B.

**Security** — RLS by `org_id`; platform keys in Secret Manager; fake-follower from a 3rd-party — store only the aggregate score; blocklist changes audited; search rate-limited 120/min/org; PII encrypted (AES-256); `manager`+ create/block/approve, `analyst` read-only.

**Test cases** — filter returns only matches; import triggers scoring job; blocked → add disabled + API 403; cross-org returns empty; deliverable update → notification < 60s; synced stats within ±2%; over-budget assignment warns (not blocks); profile PDF < 5s.

### §M2. User Onboarding  (Phase 4; scaffold tables in Phase 1)
Guided setup, product tours, progressive activation.

**User stories** — setup wizard after sign-up (profile, org, first integration) (Must); admin-customisable checklist (Should); contextual coach marks on first visit (Must); persistent checklist widget + resume (Must); admin notified when an invited user finishes (Should); skip wizard and use the app immediately (Must); seed sample/demo data (Should); admin views completion rates (Could).

**Data model** — **onboarding_checklists** `id PK, org_id FK, name, steps JSONB, is_default BOOLEAN, created_at`; **user_onboarding_progress** `id PK, user_id FK, checklist_id FK, completed_steps TEXT[], skipped_steps TEXT[], current_step, status ENUM(in_progress|completed|skipped_all), completed_at, started_at`; **product_tours** `id PK, page_key UNIQUE, steps JSONB, version INT, is_active BOOLEAN`; **user_tour_views** `user_id FK, tour_id FK, tour_version INT, dismissed_at`.

**API** — `GET /onboarding/checklist`, `PATCH /onboarding/checklist/steps/:stepId`, `GET /onboarding/checklists`, `PUT /onboarding/checklists/:id`, `GET /onboarding/tours/:pageKey`, `POST /onboarding/tours/:id/dismiss`, `GET /onboarding/analytics`, `POST /onboarding/demo-data`.

**UI** — Setup Wizard (5-step stepper, Back/Next/Skip, re-openable), Checklist Widget (collapsible drawer + progress ring), Coach Mark (spotlight overlay + tooltip).

**Acceptance criteria** — wizard auto-launches on first login only; partial progress persists across logout/login; skipping never blocks features; admin completion report within 5-min lag; tour version bump re-shows to all; demo data labelled "Demo" and excluded from real analytics; wizard invites arrive < 60s.

**Security** — HTTPS + token validated before saving any step; demo data seeded once per org (admin re-seed); tours platform-managed (tenants can't edit content); invite links expire 48h, single-use; analytics org-admin-only, not cross-org.

**Test cases** — first login triggers wizard; later logins skip; skip→resume from widget; progress survives browser restart; invite step emails < 60s; tour version bump re-triggers; demo campaign badged + excluded from aggregates.

### §M3. In-App Notification Centre  (Phase 2)
Real-time alerts, activity feed, user preferences.

**User stories** — bell with unread badge (Must); panel of recent alerts with timestamp/type/deep-link (Must); mark single/all read (Must); per-category delivery (in-app/email/none) (Must); real-time alert at >80% budget utilisation (Must); crisis-sentiment alert for my brand (Must); filter feed by category (Should); admin org-wide broadcasts (Should).

**Data model** — **notifications** `id PK, org_id FK, user_id FK NULLABLE (null=broadcast), type VARCHAR(64), category ENUM(campaign|budget|report|ai|system|social), title, body, action_url, priority ENUM(low|medium|high|critical), is_read BOOLEAN, is_archived BOOLEAN, created_at, read_at`; **notification_preferences** `user_id PK FK, preferences JSONB, quiet_hours_start TIME, quiet_hours_end TIME, updated_at`.

**API** — `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id`, `GET|PUT /notifications/preferences`, `POST /notifications/broadcast`, `GET /notifications/stream` (**SSE**). Real-time via SSE on login; **30s polling fallback** if SSE drops.

**UI** — Bell + 380px dropdown (mark-all-read, category pills, unread left-border, "View all"); full notifications page (filters + bulk actions); preferences page (category × {In-App, Email} grid + quiet-hours picker).

**Acceptance criteria** — critical notifications < 3s; badge matches unread and decrements instantly; disabling in-app for a category suppresses it; broadcast reaches all active users < 30s; no emails during quiet hours; list < 500ms for ≤1000 records; Org A never receives Org B notifications.

**Security** — SSE JWT-authenticated, dropped on token expiry; **never put raw PII in title/body — reference entity IDs**; broadcasts admin-only + audited; soft-delete then purge after 90 days via scheduled job; creation rate-limited 100/min/org.

**Test cases** — budget hits 81% → in-app < 3s; "mark all read" clears badge; in-app=false for Budget suppresses; email=false for Reports → no email, in-app still delivered; cross-org isolation; broadcast < 30s; SSE drop → polling fallback < 60s.

### §M4. Custom Dashboards  (Phase 4)
Drag-and-drop widget builder for personal and team analytics views.

**User stories** — build a personal dashboard by dragging/resizing widgets (Must); team dashboard with optional edit-lock to self (Must); widget library: KPI card, line/bar/pie, table, map, text/image (Must); configure each widget's source/date-range/filters/metrics (Must); duplicate/rename/delete + set default home (Should); export PDF/PNG (Should); admin org-level read-only template dashboards pushed to users/teams (Should); auto-refresh on a configurable interval (Should).

**Data model** — **dashboards** `id PK, org_id FK, owner_id FK, title, description, visibility ENUM(private|team|org|template), team_id FK NULLABLE, is_default BOOLEAN, refresh_interval INT (sec; 0=manual), layout JSONB, created_at, updated_at`; **dashboard_widgets** `id PK, dashboard_id FK, widget_type ENUM(kpi_card|line_chart|bar_chart|pie_chart|table|map|text|image), title, position JSONB ({x,y,w,h}), config JSONB, created_at`.

**API** — `GET /dashboards`, `POST /dashboards`, `GET /dashboards/:id`, `PATCH /dashboards/:id`, `DELETE /dashboards/:id` (soft), `POST /dashboards/:id/duplicate`, `POST /dashboards/:id/widgets`, `PATCH /dashboards/:id/widgets/:wid`, `DELETE /dashboards/:id/widgets/:wid`, `GET /dashboards/:id/widgets/:wid/data`, `POST /dashboards/:id/export`.

**UI** — Dashboard list (My / Team / Templates + "New"); Canvas edit mode (12-col grid, toolbar, widget tray, drag/resize, config drawer); KPI card config (source, metric, comparison, threshold bands, format).

**Acceptance criteria** — drag-drop positions persist after refresh; each widget loads < 2s for last-30-days; auto-refresh without page reload; team dashboards read-only to non-owners (owner/admin edit); PDF pixel-accurate, PNG ≥2×; org templates appear within 5 min; exactly one default per user, loads on login.

**Security** — queries filtered by `org_id`; BigQuery column-based row access; private dashboards invisible to others (except super_admin); export rate-limited 10/min/user; widget config JSONB strictly schema-validated (injection guard); templates editable by org admin only, with version history for rollback.

**Test cases** — rearrange → reload → preserved; line chart matches GA4 within ±1%; private invisible to same-org user; non-owner sees locked read-only team dashboard; auto-refresh within interval ±30s; PDF renders all widgets without clipping, < 5MB; default loads on login.

### §M5. Media Planning  (Phase 4)
Channel strategy, media mix, flight scheduling, budget allocation across paid channels.

**User stories** — create a media plan linked to a campaign (Must); allocate budget across channels with a visual mix (Must); create flights per channel (dates/budget/placement) (Must); Gantt media calendar across channels (Must); AI-suggested mix from objective/audience/history (Should); export as media schedule (Excel/PDF) for vendors (Must); compare planned vs actual spend per channel in real time (Should); duplicate a plan as a template (Could).

**Data model** — **media_plans** `id PK, org_id FK, campaign_id FK NULLABLE, title, objective ENUM(awareness|consideration|conversion|retention), target_audience JSONB, total_budget DECIMAL(14,2), currency CHAR(3), start_date, end_date, status ENUM(draft|approved|live|completed), approved_by FK NULLABLE, approved_at, created_by FK, created_at`; **media_plan_channels** `id PK, plan_id FK, channel ENUM(google_search|google_display|meta|tiktok|linkedin|youtube|ooh|print|tv|radio|other), allocated_budget DECIMAL(14,2), objective_kpis JSONB, notes`; **media_flights** `id PK, channel_id FK, title, placement_type, start_date, end_date, budget DECIMAL(12,2), creative_ref, actual_spend DECIMAL(12,2) DEFAULT 0, status ENUM(planned|live|paused|completed)`.

**API** — `GET /media-plans`, `POST /media-plans`, `GET /media-plans/:id`, `PATCH /media-plans/:id`, `POST /media-plans/:id/duplicate`, `POST /media-plans/:id/approve`, `POST /media-plans/:id/channels`, `PATCH /media-plans/:id/channels/:cid`, `POST /media-plans/:id/channels/:cid/flights`, `PATCH /media-plans/:id/flights/:fid`, `GET /media-plans/:id/calendar`, `POST /media-plans/:id/export`, `GET /media-plans/:id/ai-recommendations`.

**UI** — Plan summary (header, channel-mix donut, KPI table, AI panel); Media calendar Gantt (grouped by medium, week columns, coloured flight bars, filters, export); Add-flight modal (channel pre-filled, dates validated vs plan, remaining-budget indicator).

**Acceptance criteria** — channel budgets cannot exceed plan total (live remaining indicator); flight dates must fall within plan dates; Gantt handles ≤12 channels / 90-day plans without degradation; actual_spend synced from ad platforms within 1-hour lag; status→approved requires approver role + audit; Excel export one sheet per channel, PDF includes Gantt + summary; AI suggestions < 5s, labelled with confidence.

**Security** — RLS by `org_id`; approval actions audited (before/after, actor, time); exports via signed URLs (10-min); AI endpoint rate-limited 20/min/org with key in Secret Manager; RBAC: `manager` creates/edits, approver role for approval, `finance` views actual_spend.

**Test cases** — over-allocation blocked (UI error + API 400); flight outside plan dates → API 422; Gantt renders 15 flights without overlapping labels; approval updates status + writes audit; actual_spend within ±5% after 1h; Excel has a sheet per channel; duplicate creates a draft, original unchanged.

---

## 14. Appendix

**Priority legend** — **Must** (required for MVP), **Should** (important, target v1.1), **Could** (deferred to v2.0).

**Recommended agent workflow per module**
1. Create the feature branch + migration(s) (additive; downgrade tested).
2. Pydantic models + SQLAlchemy tables + Alembic migration.
3. Service layer → route handlers (no logic in routes).
4. Tests mapping to every acceptance criterion (+ the manual QA checklist entries).
5. UI screens against the OpenAPI-generated types.
6. Run lint + typecheck + tests **in Docker**; update `PROGRESS.md`; commit locally.
7. At phase end: assemble the gate (tests → manual QA → security review → restore point) and **stop for my approval**.

**Post-MVP roadmap (not in the phased MVP)**
Mobile app · Executive Copilot · Agentic AI · deeper Marketing Forecasting · GCC Trend Intelligence · ISO27001 *certification* · full competitor-intelligence depth.

---

*End of CLAUDE.md. Build phase by phase. Keep `PROGRESS.md` current. Commit locally and tag every phase; **never push to GitHub or deploy without my explicit confirmation**; **stop at every gate and wait for my approval.***
