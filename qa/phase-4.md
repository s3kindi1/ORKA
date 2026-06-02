# Phase 4 Manual QA Checklist — Reporting, Hardening & Launch

> Run against the local Docker stack (`docker compose up`).  
> Tick each box. All must be PASS before approving Phase 4 / v1.0.0-rc.

## Prerequisites

- [ ] `docker compose up` — all services healthy
- [ ] Phase 1–3 data exists (at least one org, user, campaign)
- [ ] `anthropic` and `openpyxl`/`reportlab` installed in the api container
- [ ] Backup of current DB taken: `./scripts/backup.sh pre-phase4`

---

## A. Custom Dashboards

| # | Step | Expected | Pass/Fail |
|---|------|----------|-----------|
| A-01 | `POST /api/v1/dashboards` `{"title":"Q1 Dash","visibility":"private"}` | 201 — dashboard returned with `is_default: false` | |
| A-02 | `GET /api/v1/dashboards` — same user | 200 — new dashboard in list | |
| A-03 | `POST /api/v1/dashboards/{id}/widgets` with `{"widget_type":"kpi_card","position":{"x":0,"y":0,"w":4,"h":3},"config":{"source":"campaigns","metric":"spend"}}` | 201 — widget returned | |
| A-04 | `PATCH /api/v1/dashboards/{id}/widgets/{wid}` — move position | 200 — new position in response | |
| A-05 | `GET /api/v1/dashboards` after logout + re-login | Dashboard and widget persisted | |
| A-06 | `POST /api/v1/dashboards/{id}/duplicate` | 201 — new dashboard with `"(Copy)"` in title, same widgets, status `private` | |
| A-07 | `DELETE /api/v1/dashboards/{id}` as non-owner (different user, same org) | 403 | |
| A-08 | `DELETE /api/v1/dashboards/{id}` as owner | 200 — dashboard gone from list | |
| A-09 | `POST /api/v1/dashboards/{id}/export?fmt=pdf` | 202 + `job_id` | |
| A-10 | Poll `GET /api/v1/reports/{job_id}` until `status=completed` | `download_url` is non-null | |
| A-11 | Log in as Org B user; `GET /api/v1/dashboards` | 0 results — Org A dashboards not visible | |

---

## B. Reports

| # | Step | Expected | Pass/Fail |
|---|------|----------|-----------|
| B-01 | `POST /api/v1/reports` `{"format":"excel","parameters":{"entity_type":"campaign"}}` | 202 — `status: pending` | |
| B-02 | Poll `GET /api/v1/reports/{id}` until complete | `status: completed`, `download_url` non-null | |
| B-03 | `POST /api/v1/reports` `{"format":"pdf","parameters":{}}` | 202 | |
| B-04 | Download the URL from B-02 — open the Excel file | File opens without error, contains at least one sheet titled "Report" | |
| B-05 | `GET /api/v1/reports/{other_org_job_id}` | 404 — cross-org isolation | |
| B-06 | `GET /api/v1/reports` | 200 — list of jobs for the org | |

---

## C. Onboarding

| # | Step | Expected | Pass/Fail |
|---|------|----------|-----------|
| C-01 | Create a brand-new user in a new org; first login | `GET /api/v1/onboarding/checklist` returns `status: in_progress`, `completed_steps: []` | |
| C-02 | `PATCH /api/v1/onboarding/checklist/steps/profile/complete` | `completed_steps` contains `"profile"` | |
| C-03 | Logout, log back in; `GET /api/v1/onboarding/checklist` | Same progress persisted | |
| C-04 | `PATCH /api/v1/onboarding/checklist/steps/campaign/skip` | `skipped_steps` contains `"campaign"` | |
| C-05 | `POST /api/v1/onboarding/checklist/skip-all` | `status: skipped_all` | |
| C-06 | Verify app is fully accessible after skip-all | All features accessible — skip never blocks | |
| C-07 | `POST /api/v1/onboarding/demo-data` as org_admin | 202 — after ~5s, a campaign named `[Demo] GCC Brand Launch Q1` appears in campaigns list | |
| C-08 | Call demo-data again | Idempotent — no duplicate campaign created | |
| C-09 | `GET /api/v1/onboarding/tours/dashboard` | 200 or null (no crash) | |

---

## D. Media Planning

| # | Step | Expected | Pass/Fail |
|---|------|----------|-----------|
| D-01 | `POST /api/v1/media-plans` as `manager` with valid dates and budget | 201 — status `draft` | |
| D-02 | `POST /api/v1/media-plans` as `viewer` | 403 | |
| D-03 | `POST /api/v1/media-plans/{id}/channels` `{"channel":"meta","allocated_budget":"3000"}` | 201 — channel created | |
| D-04 | `POST /api/v1/media-plans/{id}/channels` — second channel that pushes total > plan budget | 409 — "exceed" in error message | |
| D-05 | `POST /api/v1/media-plans/{id}/channels/{cid}/flights` with dates within plan range | 201 | |
| D-06 | `POST /api/v1/media-plans/{id}/channels/{cid}/flights` with `start_date` before plan start | 422 | |
| D-07 | `POST /api/v1/media-plans/{id}/approve` as `manager` | 200 — status `approved`, `approved_by` set | |
| D-08 | `POST /api/v1/media-plans/{id}/approve` again (already approved) | 409 | |
| D-09 | `POST /api/v1/media-plans/{id}/duplicate` | 201 — new plan with `"(Copy)"` in title, status `draft`, original unchanged | |
| D-10 | `POST /api/v1/media-plans/{id}/export?fmt=excel` | 202 + `job_id`; poll until `completed` | |
| D-11 | Check audit_log table after D-07 | Approval audit row with `before: {status:draft}`, `after: {status:approved}` | |

---

## E. Hardening

| # | Check | Expected | Pass/Fail |
|---|-------|----------|-----------|
| E-01 | Run `./scripts/backup.sh test` | `backups/` contains a `.sql` file; no error | |
| E-02 | Verify `backups/*.sql` is in `.gitignore` | `git status` shows no backup files | |
| E-03 | `GET /api/v1/reports/{job_id}` after job expires (simulate by setting `expires_at` to past) | `download_url` still returned (client responsible for re-requesting a new export) | |
| E-04 | Secret scan: `grep -r "ANTHROPIC\|openpyxl\|reportlab" apps/web/.next/static 2>/dev/null` | Zero matches | |
| E-05 | Audit log check: every mutation in A, B, C, D above has an audit row | All present | |
| E-06 | `password_reset_tokens` table exists in DB (`\dt` in psql) | Table present | |

---

## Sign-off

- [ ] All A, B, C, D rows: PASS
- [ ] All E hardening checks: PASS
- [ ] No High/Critical security findings open
- [ ] Backup tested and restore verified in a throwaway container

**Approved by:** ____________  **Date:** ____________
