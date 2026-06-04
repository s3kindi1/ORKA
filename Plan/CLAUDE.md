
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
| Email | SendGrid or Postmark | Transactional only; templated |
| Observability | Datadog + structured logging | Traces, metrics, logs; PII redaction on ingest |

---

## 4. Phase 0: Scaffold (✅ completed or assumed in-flight)
- Git repo + monorepo structure
- Docker Compose (web + api + postgres + redis)
- CI skeleton (GitHub Actions)
- TypeScript, linting, pre-commit hooks
- API OpenAPI schema generation + client types
- Deployment skeleton (GCP / AWS / Fly)

**→ Phase 0 is gate-passed; proceed to Phase 1 upon approval.**

---

## 5. Phase 1: Core Identity, Spaces, Budget & Dashboard Overview

**Scope: Authentication, workspaces-as-spaces, hierarchical budget management, interactive dashboard as org overview, media plan foundations, team member visibility.**

**Out of scope (deferred to Phase 2+):**
- Integrations (Google Ads, Meta, etc.) — blocked
- Notifications & In-App Alerts — blocked
- Social Intelligence & Sentiment — blocked
- Advanced AI Insights — blocked
- Competitor Intelligence — blocked

### §M1. Authentication & Workspaces  (Phase 1)

Foundational: user identity, role-based access, and org/space management.

**User stories** — sign up with email (Must); sign in / sign out / session persistence (Must); MFA (TOTP) optional setup post-signup (Must); OAuth2 (Google, Microsoft, Apple) (Must); invite users to org via email + role (Must); user can belong to ≤N orgs (Must); view & manage my orgs (Must); switch between orgs (Must); soft-delete org on request (Should); audit org membership changes (Must for admin); super_admin role for platform (Should).

**Data model** — **users** `id PK, email UNIQUE NOT NULL, password_hash, mfa_secret, mfa_enabled, created_at, updated_at, is_active`; **organisations** `id PK, name, slug UNIQUE, owner_id FK, plan ENUM(free|pro|enterprise), max_users INT, created_at, updated_at, deleted_at NULLABLE`; **org_members** `user_id FK, org_id FK, role ENUM(member|manager|admin|finance|viewer), joined_at, invited_by FK NULLABLE, invited_at NULLABLE, metadata JSONB`; **teams** `id PK, org_id FK, name, description, created_by FK, created_at, updated_at`; **team_members** `user_id FK, team_id FK, role ENUM(member|lead), joined_at`.

**API** — `POST /auth/signup`, `POST /auth/signin`, `POST /auth/refresh`, `POST /auth/mfa/setup`, `POST /auth/mfa/verify`, `POST /auth/oauth/callback`, `GET /me`, `PATCH /me`, `DELETE /me`, `GET /organisations`, `POST /organisations`, `GET /organisations/:id`, `PATCH /organisations/:id`, `POST /organisations/:id/invite`, `GET /organisations/:id/members`, `PATCH /organisations/:id/members/:uid`, `DELETE /organisations/:id/members/:uid`, `POST /organisations/:id/teams`, `GET /organisations/:id/teams`, `PATCH /organisations/:id/teams/:tid`, `DELETE /organisations/:id/teams/:tid`.

**UI** — Sign-up form (email, password, opt. company); Sign-in form + MFA input; OAuth button row; Workspace picker (my orgs + "Create new" or "Request invite"); Team switcher sidebar.

**Acceptance criteria** — signup → verify email → auto-login < 3s; MFA prompt appears pre-set, optional to skip; OAuth token never hits frontend unencrypted; invite creates pending member, email < 60s; role change by admin audited; switch org preserves user's query state (e.g. active campaign filter); org deletion soft; user can delete their account + cascade purge within 90 days.

**Security** — passwords ≥12 char, bcrypt cost ≥12; MFA codes single-use, 30s window, backed up; OAuth state verified + PKCE; JWT in httpOnly cookies, 15min expiry, refresh token 7d; no session tokens in URLs; audit log for role changes, invites, logins; CORS scoped to origin.

**Test cases** — signup email taken → 400; MFA setup + verify → enabled; OAuth state mismatch → 403; invite non-member → email in <60s; pending invite survives logout/login; role → manager allows team create; switch org → user still sees their teams (not other org's).

---

### §M1b. Spaces (Phase 1 — NEW)

Hierarchical budget & workspace structure replacing simple "dashboards". Spaces are containers for campaigns, budgets, team members, and media plans.

**User stories** — create a space (private or public) within an org (Must); invite team members to a space (Must); see all team members in a space with roles and avatars (Must); view space-level budget allocation (Must); budget drill-down: org total → department → space (Must); each space has a linked media plan (Must); private spaces visible only to members (Must); public spaces visible org-wide (Should); space access control via roles (Must); admin see all spaces + team assignments in one view (Must); archive/soft-delete space (Should).

**Data model** — **spaces** `id PK, org_id FK, name, description, visibility ENUM(private|public), parent_space_id FK NULLABLE (hierarchical), owner_id FK, created_by FK, created_at, updated_at, archived_at NULLABLE`; **space_members** `user_id FK, space_id FK, role ENUM(viewer|contributor|manager|lead), joined_at, invited_by FK NULLABLE, avatar_url TEXT, display_name TEXT`; **space_budgets** `id PK, space_id FK, period ENUM(quarterly|annual|custom), total_amount DECIMAL(14,2), currency CHAR(3), allocated_amount DECIMAL(14,2), spent_amount DECIMAL(12,2) DEFAULT 0, status ENUM(draft|approved|active|closed), approved_by FK NULLABLE, approved_at, created_at, updated_at`; **budget_allocations** `id PK, space_budget_id FK, category VARCHAR(64) (e.g., "paid_media", "content", "influencer"), allocated_amount DECIMAL(12,2), spent_amount DECIMAL(12,2) DEFAULT 0, notes TEXT`.

**API** — `GET /organisations/:org_id/spaces`, `POST /organisations/:org_id/spaces`, `GET /organisations/:org_id/spaces/:space_id`, `PATCH /organisations/:org_id/spaces/:space_id`, `DELETE /organisations/:org_id/spaces/:space_id` (soft), `POST /organisations/:org_id/spaces/:space_id/members`, `GET /organisations/:org_id/spaces/:space_id/members`, `PATCH /organisations/:org_id/spaces/:space_id/members/:uid`, `DELETE /organisations/:org_id/spaces/:space_id/members/:uid`, `GET /organisations/:org_id/spaces/:space_id/budget`, `POST /organisations/:org_id/spaces/:space_id/budget`, `PATCH /organisations/:org_id/spaces/:space_id/budget/:bid`, `GET /organisations/:org_id/spaces/:space_id/budget/allocations`, `POST /organisations/:org_id/spaces/:space_id/budget/allocations`, `GET /organisations/:org_id/budget/overview` (hierarchical org → department → space view), `GET /organisations/:org_id/admin/team-roster` (admin view with all spaces and members).

**UI** — 
- **Spaces sidebar/nav:** tree view (org total at top, expandable spaces, counts of members/budget)
- **Space detail page:** members section (grid of member cards with avatar, name, role, invite button), budget card (allocated/spent/remaining with timeline bar), link to media plan
- **Budget overview dashboard:** org level at top (total budget, allocated, remaining, %) → expandable by department → by space (drilldown view, visual indicators)
- **Admin team roster:** full space grid (name, member count, budget allocated/spent), searchable by member name, filterable by space or role, member-to-space mapping

**Acceptance criteria** — space creation < 1s; team member list renders < 500ms for ≤100 members per space; budget hierarchy enforces: space allocated ≤ dept allocated ≤ org total (live validation); private spaces not visible to non-members (API + UI); archived spaces soft-delete + exclude from dashboards; admin view shows all spaces with member counts + budget status; drill-down from org → space budget < 2s; team roster pagination/search handles 500+ members without lag.

**Security** — RLS by `org_id` + `space_id`; invite creates pending member until accepted; role-based access: viewer only read, contributor can see budget but not approve, manager/lead can approve, admin unrestricted; audit all budget changes; space data never leaks to unauthorized users; admin roster endpoint restricted to admin role.

**Test cases** — create space → appears in sidebar; add member → they can view (if permission); private space → member B can't see; budget over-allocation blocked (live UI error + API 400); org budget = sum of dept budgets = sum of space budgets; archived space hidden from dashboards; admin can see 5 spaces with 20 members total in < 2s; hierarchy: parent space total ≥ sum of child space allocations; team roster renders 200 members with search < 1s.

---

### §M2. Campaigns (Phase 1)

Campaign creation, approval workflow, and linking to spaces.

**User stories** — create a campaign linked to a space (Must); draft → pending approval → approved → live states (Must); campaign accessible only to space members (Must); view campaign details (objective, audience, KPIs, start/end dates) (Must); edit draft campaign (Must); approve campaign (manager/finance role) (Must); pause/resume live campaign (Must); archive completed campaign (Should); bulk actions on campaigns (Should).

**Data model** — **campaigns** `id PK, space_id FK, org_id FK, title, description, objective ENUM(awareness|consideration|conversion|retention|engagement), target_audience JSONB, kpis JSONB (e.g. {impressions, clicks, conversions}), start_date, end_date, status ENUM(draft|pending_approval|approved|live|paused|archived), budget DECIMAL(12,2) NULLABLE, created_by FK, created_at, approved_by FK NULLABLE, approved_at NULLABLE, updated_at`; **campaign_audits** `id PK, campaign_id FK, action VARCHAR(64), actor_id FK, timestamp, before_state JSONB, after_state JSONB`.

**API** — `GET /spaces/:space_id/campaigns`, `POST /spaces/:space_id/campaigns`, `GET /spaces/:space_id/campaigns/:cid`, `PATCH /spaces/:space_id/campaigns/:cid`, `POST /spaces/:space_id/campaigns/:cid/approve`, `POST /spaces/:space_id/campaigns/:cid/pause`, `POST /spaces/:space_id/campaigns/:cid/archive`, `DELETE /spaces/:space_id/campaigns/:cid` (draft only).

**UI** — Campaign list (filters by status; "New Campaign" button); Campaign detail (header with status badge; edit form for draft; read-only for approved; approve button for pending; pause/resume toggles for live); Linked to space budget (shows allocated budget for campaign); Status indicators with timestamps.

**Acceptance criteria** — non-approver cannot see approve button; status transition enforced (draft → pending → approved, not draft → live); KPIs persist; archived campaigns excluded from live dashboards; audit log tracks all status changes; campaign dates must fall within space dates (if space has bounds); approver name + timestamp on approval.

**Security** — only space members can view/edit; approval by role RBAC (manager/finance); audit all transitions; campaign data RLS by `space_id + org_id`.

**Test cases** — create draft → edit → submit for approval; approver sees approve button; non-approver doesn't; status→approved → audit log records actor + timestamp; pause live campaign → live_status = paused; list campaigns filtered by status = approved + live only for viewers.

---

### §M3. Budget Management (Phase 1)

Hierarchical budget allocation: org → department/team → space → campaign. Real-time spend tracking against allocation.

**User stories** — set org-level annual/quarterly budget (Must); see budget breakdown by department (Must); allocate to spaces (Must); sub-allocate within space (e.g., paid_media, content, influencer) (Must); track spend in real time against allocation (Must); budget utilization alerts (Should); approver role can lock budget (Must); historical budget tracking (Should); budget vs spend comparison (Must); finance role has read-only access (Must); budget utilization heatmap (color-coded by % used) (Must).

**Data model** — **org_budgets** `id PK, org_id FK, period VARCHAR(64) (e.g., 'Q1 2024', 'FY 2024'), total_amount DECIMAL(14,2), currency CHAR(3), status ENUM(draft|approved|active|closed), approved_by FK NULLABLE, approved_at, created_at, updated_at`; **department_budgets** (alias: team budget within org) `id PK, org_budget_id FK, team_id FK NULLABLE, name, allocated_amount DECIMAL(12,2), spent_amount DECIMAL(12,2) DEFAULT 0, status ENUM(active|archived)`; **space_budgets** (see §M1b); **campaign_budgets** `campaign_id FK, allocated_amount DECIMAL(12,2), spent_amount DECIMAL(12,2) DEFAULT 0`; **budget_transactions** `id PK, space_id FK NULLABLE, campaign_id FK NULLABLE, type ENUM(allocation|spend|adjustment), amount DECIMAL(12,2), actor_id FK, timestamp, note TEXT`.

**API** — (see §M1b for Spaces endpoints); + `GET /organisations/:org_id/budget/overview`, `POST /organisations/:org_id/budget`, `PATCH /organisations/:org_id/budget/:bid`, `GET /organisations/:org_id/budget/transactions`, `POST /organisations/:org_id/budget/lock` (admin/finance only), `GET /organisations/:org_id/budget/forecast` (projected spend), `GET /organisations/:org_id/budget/utilization` (heatmap data).

**UI** — 
- **Budget overview dashboard:** org total at top (donut/bar: allocated vs available, remaining % in prominent font); expandable tree: org → teams/departments → spaces → campaigns; each row shows allocated, spent, remaining, % utilization (color-coded: red >80%, yellow 60-80%, green <60%)
- **Budget form:** input total, period selector, approval workflow, lock toggle (admin only)
- **Utilization heatmap:** grid view of spaces with color intensity based on % used; hover for details (allocated, spent, remaining)
- **History panel:** past 10 transactions, date range filter, export button

**Acceptance criteria** — budget tree loads < 2s for 100+ nodes; allocated ≤ parent budget (live validation); spend sync from integrations or manual entry < 1h lag; utilization color-coding matches criteria (red >80%, yellow 60-80%, green <60%); finance can export budget sheet (Excel); budget lock prevents edits by non-admins; historical data retained ≥2 years; heatmap renders 50+ spaces with color coding, interactive drill-down.

**Security** — RLS by `org_id`; finance role read-only; manager/admin can allocate; approval required to lock; audit all budget changes; no accidental over-allocation (API enforces); locked budget prevents unauthorized edits.

**Test cases** — allocate to space > org total → API 400; lock budget → non-admin edit blocked; spend syncs within 1h; filter transactions by date → correct subset; export → valid Excel with all cols; tree expand/collapse → state persists; utilization >80% → red indicator; heatmap color matches utilization %; drill-down preserves date filters.

---

### §M4. Interactive Dashboard Overview (Phase 1 — REVISED)

The dashboard is the org/space overview page. It is **not** a custom widget builder in Phase 1 (moved to Phase 4). Instead, it is a fixed-layout, data-driven overview with real-time links to spaces, campaigns, budgets, and media plans.

**User stories** — on login, see org-level dashboard (Must); dashboard shows: org budget status, active campaigns, spaces overview (members, budget utilization), media plans in flight, key KPIs (Must); click space card to drill into space dashboard (Must); space dashboard shows: space budget, campaigns in space, team members with avatars/roles, linked media plan status (Must); admin can see all spaces + team members org-wide with a team roster view + admin analytics (Must); dashboard auto-refreshes every 30s or on manual click (Should); dashboard KPIs linked to data sources (budget, campaigns, media plans) (Must); export dashboard snapshot as PDF (Should); no custom widget builder in Phase 1 (deferred to Phase 4).

**Data model** — No new tables; dashboard aggregates from **spaces**, **space_budgets**, **campaigns**, **space_members**, **media_plans** (see §M5). Dashboard state (e.g., selected space, refresh interval) stored client-side (localStorage or React context, not DB).

**API** — `GET /organisations/:org_id/dashboard` (returns org overview: spaces, budget status, active campaigns, media plans), `GET /organisations/:org_id/spaces/:space_id/dashboard` (returns space overview: members, budget, campaigns, linked media plan), `GET /organisations/:org_id/dashboard/admin` (admin roster + analytics: all spaces, member list, roles, budget allocation breakdown).

**UI** — 
- **Org dashboard (landing page after login):**
  - Top card: org budget (allocated/spent/remaining with %; donut chart showing utilization; color-coded: red >80%, yellow 60-80%, green <60%)
  - Card grid below:
    - "Active Spaces" (count, grid of member avatars up to 5, "View all" link)
    - "In-Flight Campaigns" (count, status breakdown pie chart: approved, live, paused)
    - "Media Plans" (count, status breakdown: draft, approved, live, completed)
  - Quick-link buttons to each section
  - Auto-refresh indicator (30s countdown visible)

- **Space dashboard:**
  - Space name + members (grid of avatars + names + roles, max 8 shown, "View all" link)
  - Space budget card (allocated, spent, remaining, timeline bar with milestone markers)
  - Linked media plan card (if exists: title, status badge, channel mix donut, budget, "View plan" link)
  - Campaigns in space (table: name, status badge, dates, assigned user)

- **Admin view:**
  - Full org roster (tree: spaces → members, searchable by name, filterable by role/space)
  - Admin analytics: top 5 spaces by spend, budget utilization heatmap (grid of spaces), member distribution chart
  - Admin can click any member to see their space assignments + role

**Acceptance criteria** — org dashboard loads < 2s; space dashboard loads < 1.5s; member avatars/names/roles accurate & current (pulled from profile on login); budget donut matches budget service data within ±$1; auto-refresh within ±10s of set interval; PDF export includes all visible cards, legible fonts, < 5MB; drill from org dashboard to space dashboard < 500ms; admin roster renders 200+ members without lag; heatmap color intensity matches utilization %.

**Security** — org dashboard visible only to org members (RLS + auth check); space dashboard visible only to space members; admin view (roster + analytics) restricted to admin role; no PII beyond name/email in exports; dashboard API responses filtered by `org_id + user_role`; audit admin analytics access.

**Test cases** — login → org dashboard renders in < 2s; space budget = sum of campaign budgets in space; member avatars match profile photos; admin view shows spaces A, B, C with correct member counts; PDF snapshot includes all visible data + is < 5MB; refresh every 30s updates numbers within ±10s; click "View all spaces" → space list page; click member card → space assignment details; heatmap grid color-coded: red >80%, yellow 60-80%, green <60%.

---

### §M5. Media Planning (Phase 1 — FOUNDATIONS)

Create media plans linked to spaces/campaigns. Phase 1 covers: plan creation, channel allocation, flight scheduling, link to dashboard and influencer page. Advanced AI recommendations and real-time spend sync deferred to Phase 2+.

**User stories** — create a media plan linked to a space or campaign (Must); allocate budget across channels (Google, Meta, TikTok, LinkedIn, YouTube, etc.) with visual mix (Must); create flights per channel (dates, budget, placement) (Must); Gantt calendar showing flight timeline across channels (Must); link media plan to dashboard (visible in space overview and org dashboard) (Must); link to influencer page (show which influencers align with plan objectives) (Should); export plan as Excel/PDF for vendors (Must); media plan status (draft/approved/live/completed) (Must); approval workflow (manager/approver role) (Must); track plan progress vs budget (Must).

**Data model** — **media_plans** `id PK, org_id FK, space_id FK NULLABLE, campaign_id FK NULLABLE, title, objective ENUM(awareness|consideration|conversion|retention), total_budget DECIMAL(14,2), currency CHAR(3), start_date, end_date, status ENUM(draft|pending_approval|approved|live|completed), approved_by FK NULLABLE, approved_at, created_by FK, created_at, updated_at`; **media_plan_channels** `id PK, plan_id FK, channel ENUM(google_search|google_display|meta|tiktok|linkedin|youtube|ooh|print|tv|radio|other), allocated_budget DECIMAL(14,2), objective_kpis JSONB (e.g., {target_reach, target_cpc, target_impressions}), notes TEXT`; **media_flights** `id PK, channel_id FK, title, placement_type VARCHAR(64), start_date, end_date, budget DECIMAL(12,2), creative_ref TEXT, status ENUM(planned|live|paused|completed)`; **media_plan_influencers** `media_plan_id FK, influencer_id (string, external ref), channel VARCHAR(64), alignment_score DECIMAL(3,2) (e.g., 0.85), added_at`.

**API** — `GET /spaces/:space_id/media-plans`, `POST /spaces/:space_id/media-plans`, `GET /spaces/:space_id/media-plans/:mid`, `PATCH /spaces/:space_id/media-plans/:mid`, `POST /spaces/:space_id/media-plans/:mid/approve`, `POST /spaces/:space_id/media-plans/:mid/channels`, `PATCH /spaces/:space_id/media-plans/:mid/channels/:cid`, `POST /spaces/:space_id/media-plans/:mid/channels/:cid/flights`, `PATCH /spaces/:space_id/media-plans/:mid/flights/:fid`, `GET /spaces/:space_id/media-plans/:mid/calendar` (Gantt), `POST /spaces/:space_id/media-plans/:mid/export`, `POST /spaces/:space_id/media-plans/:mid/influencers/:iid/link`, `DELETE /spaces/:space_id/media-plans/:mid/influencers/:iid`, `GET /spaces/:space_id/media-plans/:mid/influencers`.

**UI** — 
- **Media plan list:** space view, status filters (draft, pending, approved, live, completed), "New Plan" button
- **Plan detail:**
  - Header (status badge, dates, total budget)
  - Channel allocation table (editable: channel, allocated budget, % of total, KPI targets); "Add channel" button
  - Gantt calendar (channels as rows, weeks as columns, flight bars color-coded by channel; drill-down to edit flight dates, budget, placement)
  - Linked campaigns/influencers section (thumbnails or list of influencer references with alignment scores)
  - Export button (Excel/PDF)
- **Add channel modal:** channel dropdown, budget input, live remaining budget indicator, validate against plan total
- **Add flight modal:** flight title, dates validated vs plan + channel, budget input, placement type selector

**Acceptance criteria** — channel budgets cannot exceed plan total (live validation, API 400); flight dates within plan dates (validation); Gantt renders ≤12 channels, ≤90 days without degradation; status→approved requires approver role + audit; Excel export: one sheet per channel + summary sheet (totals, allocations, dates); PDF includes Gantt + summary; approve button visible only to approver role; status transitions: draft → pending_approval → approved → live → completed; influencer link persists; export includes influencer list with alignment scores.

**Security** — RLS by `space_id + org_id`; approval audited; exports via signed URLs (10-min expiry); role-based access: contributor creates/edits, approver approves, finance views budget; media plan data never leaks to non-space members.

**Test cases** — over-allocate to channels → API 400 + UI error; flight dates outside plan → 422; Gantt shows 8 flights across 4 channels, no overlapping labels; approval updates status + audit log; export Excel has correct channel breakdown + influencer list; approve button hidden from non-approvers; space members see linked plans on space dashboard; link influencer → reference appears in plan + in export.

---

### §M6. Influencer Pages - Phase 1 Link (Phase 1 — MINIMAL)

In Phase 1, set up structure for linking influencers to media plans. Full influencer management and profiles deferred to Phase 2+.

**User stories** — media plan can reference influencer list (link, not embedded) (Should); view influencers linked to a media plan (Should); export plan with influencer recommendations + alignment scores (Should); see aligned influencers based on media plan objective (Could).

**Data model** — **media_plan_influencers** (see §M5) `media_plan_id FK, influencer_id (string, external ref), channel VARCHAR(64), alignment_score DECIMAL(3,2), added_at` (link table, no full influencer profile in Phase 1).

**API** — `POST /media-plans/:mid/influencers/:iid/link` (add reference), `DELETE /media-plans/:mid/influencers/:iid` (remove reference), `GET /media-plans/:mid/influencers` (list referenced), `GET /spaces/:space_id/influencers/recommendations?objective=awareness` (stub; recommend influencers based on plan objective, deferred logic to Phase 2).

**UI** — 
- **Media plan detail:** "Linked Influencers" section (show list of influencer IDs, names if available, channels, alignment scores as % badges; "Add influencer" button; "Remove" links)
- **Add influencer modal:** influencer ID/search input, channel selector (pre-filled from plan if single-channel), alignment score input (1-100), add button
- **Export:** include influencer list with alignment scores in PDF/Excel

**Acceptance criteria** — can link plan to external influencer reference; reference persists across sessions; export includes influencer list with scores; alignment score range 0-100 (displayed as %); remove influencer → no longer listed.

**Security** — link/unlink audited; influencer data kept minimal (no PII in Phase 1); media plan visibility controls apply (only space members can see linked influencers).

**Test cases** — add influencer ref to plan → linked influencers list updated; remove ref → no longer listed; export includes influencer list + alignment scores; link persists after logout/login; only space members can see influencer links.

---

## 6. Technology & Quality Standards

### 6.1 API Design
- RESTful routes, OpenAPI spec auto-generated from FastAPI + Pydantic
- Paginated responses (limit, offset, total_count, has_next)
- Errors: consistent JSON `{code, message, details}`
- No raw SQL; SQLAlchemy only
- Async all the way (FastAPI)
- Cache GET routes ≥ 1min where safe (Redis key = route + params hash)

### 6.2 Frontend Standards
- Next.js App Router, RSCs for non-interactive layouts
- TanStack Query for server state (cache, refetch, mutations)
- Tailwind + shadcn/ui components
- TypeScript strict mode
- No `any` types; discriminated unions for complex state
- Shadcn components re-exported from `@/components/ui`

### 6.3 Secrets & Security
**Frontend code:**
- Zero secrets in bundled code
- ENV vars prefixed `NEXT_PUBLIC_` **only for non-sensitive** values (e.g., `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_SENTRY_DSN`)
- **Never** `NEXT_PUBLIC_API_KEY`, `NEXT_PUBLIC_JWT_SECRET`, `NEXT_PUBLIC_DB_URL`, etc.
- Server env vars in `process.env.SECRET_NAME` inside Server Actions or API routes, never in client code
- Pre-commit hook: runs `gitleaks` on all changes; fails if secret pattern detected
- CI secret scan: greps built bundle (`.next/standalone/server.js`, etc.) for patterns like `api[_-]key`, `secret`, `token` (case-insensitive); fails build if found
- Environment file: `.env.local` (gitignored) for local dev; `.env.example` lists needed vars (no values)

**Backend secrets:**
- API keys, DB passwords, JWT secret, OAuth credentials in `.env` (gitignored)
- In production: Secrets Manager (AWS Secrets Manager / Google Secret Manager) 
- Never log secrets; mask in error responses
- Incoming requests validated + rate-limited before processing

### 6.4 Performance & Algorithmic Standards
- **O(n) rule:** paginated endpoints must be ≤ O(1) per-page; full-table scans ≥ O(n log n) only with pagination limits
- **List endpoints:** hard limit ≤1000 items per page; default ≤50
- **Nested endpoints:** ≤3 levels deep (e.g., `/orgs/:id/spaces/:sid/campaigns/:cid/...`)
- **Query complexity:** no N+1; use `joinedload` or explicit eager-load
- **Cache busting:** tag-based (e.g., Redis tag `space:{space_id}:*` invalidated on any space update)
- **Database indices:** all FK, all filter+sort columns, all `org_id` (for RLS)

---

## 7. Role & Permission Matrix (Phase 1)

| Resource | Viewer | Contributor | Manager | Finance | Admin |
|---|---|---|---|---|---|
| View org | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create space | ✗ | ✗ | ✓ | ✗ | ✓ |
| Invite to space | ✗ | ✗ | ✓ | ✗ | ✓ |
| View space members | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create campaign | ✗ | ✓ | ✓ | ✗ | ✓ |
| Approve campaign | ✗ | ✗ | ✓ | ✓ | ✓ |
| View budget | ✓ | ✓ | ✓ | ✓ | ✓ |
| Edit budget | ✗ | ✗ | ✓ | ✗ | ✓ |
| Approve budget | ✗ | ✗ | ✗ | ✓ | ✓ |
| Create media plan | ✗ | ✓ | ✓ | ✗ | ✓ |
| Approve media plan | ✗ | ✗ | ✓ | ✓ | ✓ |
| View admin roster | ✗ | ✗ | ✗ | ✗ | ✓ |
| Access admin analytics | ✗ | ✗ | ✗ | ✗ | ✓ |
| Dashboard access | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## 8. Testing & QA

### 8.1 Automated tests (write as you build)
- **Unit:** Pydantic models, service layer (SQLAlchemy query builders, no DB)
- **Integration:** API endpoints (hit real DB in Docker), transaction rollback after each test
- **E2E:** Critical user flows (signup → space create → campaign approve → media plan create) in Playwright
- **Fixture:** seeded data (test org, users, spaces, campaigns, media plans)

### 8.2 Manual QA checklist for Phase 1
- [ ] Sign up → verify email → auto-login
- [ ] Create org → invite user → user accepts invite + joins
- [ ] Create space (private) → invite members → private space not visible to non-members
- [ ] Create space (public) → visible org-wide
- [ ] View org budget overview → drill to space → drill to campaign
- [ ] Allocate budget to space → over-allocate attempt blocked (UI + API)
- [ ] Create campaign → draft → submit for approval → approver sees approve button → approve → status = approved
- [ ] Create media plan → allocate channels → add flights → Gantt renders
- [ ] Edit draft media plan → change channel budget → total respected
- [ ] Approve media plan → status changes → audit logged
- [ ] View org dashboard → spaces card shows members + budget; campaigns card shows active; media plans card shows in-flight
- [ ] View space dashboard → members list with avatars/roles, budget card, linked media plan
- [ ] Admin view → sees all spaces + member roster; can click member to see assignments
- [ ] Admin analytics → heatmap color-coded by budget utilization; top spaces by spend visible
- [ ] Export media plan as Excel → correct channels + summary + influencer list
- [ ] Export dashboard as PDF → all cards visible, legible, < 5MB
- [ ] Link influencer to media plan → reference appears on plan + in export
- [ ] Auto-refresh dashboard every 30s → numbers update without page reload
- [ ] Multiple browsers / incognito → session isolated
- [ ] Role-based: viewer can't create campaign; contributor can't approve; finance can't edit space; admin can see all
- [ ] Budget utilization indicator: red >80%, yellow 60-80%, green <60% (dashboard + budget overview)
- [ ] Team roster pagination: 200+ members load smoothly with search/filter

---

## 9. Git & Restore Points

### 9.1 Commit discipline
- Small, atomic commits (one feature/fix per commit)
- Conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`
- Example: `feat: add space budget hierarchy with RLS`
- Never commit secrets (pre-commit hook prevents it)

### 9.2 Phase completion
- At phase end, create annotated tag: `git tag -a phase-1-complete -m "Phase 1: Auth, Spaces, Budget, Dashboard, Media Plans"`
- Tag marks stable state; use for rollback if needed
- Do **not** force-push shared history; use `git revert` for fixes to pushed commits

### 9.3 Restore runbook (if needed)
1. `git log --oneline --all | grep phase-1`
2. `git checkout phase-1-complete` (detached HEAD; inspect)
3. If good, reset: `git reset --hard phase-1-complete`
4. Restore DB: `pg_restore -d gcc_dev ./backups/phase-1-complete.sql`
5. Rebuild images: `docker compose build && docker compose up`

---

## 10. Security Review Checklist (Phase 1)

- [ ] **Auth:** Passwords ≥12 char, bcrypt cost ≥12; MFA single-use codes, 30s window; JWT in httpOnly cookies, 15min expiry
- [ ] **Secrets:** No `NEXT_PUBLIC_` sensitive vars; pre-commit gitleaks passes; CI bundle scan passes
- [ ] **RLS:** org_id + space_id enforced on all queries (audit via query logs)
- [ ] **RBAC:** role-based access verified (viewer can't create, contributor can't approve, etc.; admin can see all)
- [ ] **Data leakage:** cross-org isolation test passed (Org A user cannot query Org B data); cross-space isolation verified
- [ ] **SQL Injection:** all queries via SQLAlchemy ORM, Pydantic validation on inputs
- [ ] **CORS:** origin whitelist set; no `*`
- [ ] **Rate limiting:** login (5/min), API endpoints (100/min default, adjust per route)
- [ ] **Audit logging:** org membership, budget changes, campaign approvals, media plan approvals, admin actions logged with actor + timestamp
- [ ] **Error handling:** no stack traces, secrets, or PII in error responses
- [ ] **Dependency vulnerabilities:** `npm audit`, `pip check` pass
- [ ] **Docker:** no hardcoded secrets in images; env-file only
- [ ] **DB:** passwords rotated; backups encrypted; replication secured
- [ ] **Admin access:** admin roster endpoint restricted to admin role; admin analytics audit-logged

---

## 11. Phase Completion Report Template

**Phase:** 1  
**Date completed:** YYYY-MM-DD  
**Commits:** (list key commits)  
**Docker image tags:** `api:phase-1`, `web:phase-1`  

### What was built
- [x] Authentication (email, OAuth, MFA)
- [x] Workspaces + org/role management
- [x] Spaces (private/public, member management, budget hierarchy, team roster view)
- [x] Budget management (org → space → campaign allocation, utilization tracking, heatmap)
- [x] Campaigns (draft → approval → live workflow, audit logging)
- [x] Interactive dashboard (org overview, space drill-down, admin roster + analytics)
- [x] Media planning (plan creation, channel allocation, flights, Gantt, export, influencer linking)
- [x] Influencer linking (minimal, reference-based)

### Test results
- Unit tests: `npm run test:unit` → **X passed, 0 failed**
- Integration tests: `npm run test:integration` → **X passed, 0 failed**
- E2E: `npm run test:e2e` → **X passed, 0 failed** (Playwright, 8+ critical flows)
- Lint: `npm run lint` + `npm run typecheck` → **0 errors**
- Security: `npm run scan:secrets` + CI bundle scan → **0 detected**

### Manual QA checklist
(See §8.2; tick all boxes after running through each scenario)

### Security review
(See §10; summarize findings and resolutions)

### Restore point
- Git tag: `git log --grep="phase-1" | head -1`
- DB backup: `./backups/phase-1-complete.sql` (size: X MB, encrypted: yes)

### Open issues
(List any deferred work or known limitations)

**Ask:** Approve Phase 1 to proceed to Phase 2? (yes / changes needed)

---

## 12. Phase 2+ Roadmap (deferred; not in MVP)

- **Phase 2:** Integrations (Google Ads, Meta, TikTok, LinkedIn, YouTube APIs), Real-time spend sync, Notifications & In-App Alerts, Social Intelligence (sentiment, trending topics), Influencer profiles & management
- **Phase 3:** AI Insights (budget optimization, anomaly detection, forecasting), Advanced reporting, Competitor Intelligence
- **Phase 4:** Custom dashboards (widget builder), Advanced media planning (AI recommendations, real-time bid optimization)
- **Post-MVP:** Mobile app, Executive Copilot, Agentic AI, GCC Trend Intelligence, ISO27001 certification

---

*End of CLAUDE.md (Phase 1 Edition — Updated with Spaces, Budget Hierarchy, Interactive Dashboard Overview, Team Member Visibility, and Media Plan Linking). Build phase by phase. Keep `PROGRESS.md` current. Commit locally and tag every phase; **never push to GitHub without my explicit confirmation**; **stop at every gate and wait for my approval.***
