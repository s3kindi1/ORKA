# Phase 3 Manual QA Checklist — Intelligence & Integrations

> Run against the local Docker stack (`docker compose up`).  
> Tick each box. All must be PASS before approving Phase 3.

## Prerequisites

- [ ] `docker compose up` — all services healthy (api, worker, db, redis, web, mail)
- [ ] Phase 2 data exists: at least one org, user, and campaign in the DB
- [ ] `.env` has `ANTHROPIC_API_KEY` set (even a placeholder — graceful fallback will be tested)

---

## A. Integrations

| # | Step | Expected Result | Pass/Fail |
|---|------|-----------------|-----------|
| A-01 | `POST /api/v1/integrations` with `{"provider": "google_analytics", "credentials": {}, "config": {}}` as `org_admin` | 201 — integration record returned, no credentials in response body | |
| A-02 | `GET /api/v1/integrations` as `viewer` | 200 — list returned, `credentials` field absent from response | |
| A-03 | `POST /api/v1/integrations/{id}/sync` (from A-01) | 202 — `sync_log_id` in body | |
| A-04 | `GET /api/v1/integrations/sync-logs/{log_id}` (from A-03) — poll until status ≠ pending | `status` transitions from `pending` → `running` → `completed` (mock returns 42 records) | |
| A-05 | `DELETE /api/v1/integrations/{id}` as `manager` | 403 — only `org_admin` may disconnect | |
| A-06 | `DELETE /api/v1/integrations/{id}` as `org_admin` | 200 — `"Integration disconnected."` | |
| A-07 | `POST /api/v1/integrations` (same org, same provider as A-01 re-created) | 201 — upserts: does NOT create duplicate (unique constraint upheld) | |

---

## B. AI Gateway

| # | Step | Expected Result | Pass/Fail |
|---|------|-----------------|-----------|
| B-01 | `POST /api/v1/ai/campaigns/{id}/summary` — valid campaign | 200 — body has `is_ai_generated: true`, `confidence` ≥ 0.0, non-empty `content` | |
| B-02 | Inspect response for any secret patterns (API key, `ANTHROPIC_API_KEY`) | No secrets present in response body | |
| B-03 | `POST /api/v1/ai/recommendations` with `{"context": {"campaign": "Q1", "budget_used_pct": 75}}` | 200 — labelled AI-generated with recommendations | |
| B-04 | Send 21 requests to any AI endpoint within 1 minute from the same org | 21st request returns 429 with rate-limit error | |
| B-05 | Set `ANTHROPIC_API_KEY=""` in `.env`, restart api, call summary | 200 — graceful degradation: content says "temporarily unavailable", confidence = 0.0 | |

---

## C. Influencer Intelligence

| # | Step | Expected Result | Pass/Fail |
|---|------|-----------------|-----------|
| C-01 | `POST /api/v1/influencers` as `manager` with `follower_count: 5000` | 201 — status `pending`, tier auto-set to `nano`, fake_follower_score = 0 initially | |
| C-02 | Wait ~10s (Celery worker runs fake-follower job) | `GET /api/v1/influencers/{id}` — `fake_follower_score` ≠ 0, `fake_follower_scored_at` set | |
| C-03 | `POST /api/v1/influencers` as `viewer` | 403 | |
| C-04 | `POST /api/v1/influencers/{id}/approve` as `manager` | 200 — status = `approved` | |
| C-05 | `GET /api/v1/influencers?platform=instagram&min_followers=1000` | 200 — only `approved` influencers returned, all match filter | |
| C-06 | `POST /api/v1/influencers/{id}/blocklist` as `manager` | 200 — status = `blocked` | |
| C-07 | `POST /api/v1/influencers/{blocked_id}/approve` | 409 — cannot approve a blocked influencer | |
| C-08 | Search for blocked influencer via `GET /api/v1/influencers` | 0 results — blocked influencers excluded from default search | |
| C-09 | Create influencer in Org A; log in as Org B user; `GET /api/v1/influencers` | 0 results — cross-org isolation confirmed | |

---

## D. Social Intelligence

| # | Step | Expected Result | Pass/Fail |
|---|------|-----------------|-----------|
| D-01 | `POST /api/v1/social/topics?name=BrandX&keywords=orka,gcc` as `analyst` | 201 — topic created with keyword list | |
| D-02 | `POST /api/v1/social/topics` as `viewer` | 403 | |
| D-03 | `GET /api/v1/social/topics` | 200 — list includes newly created topic | |
| D-04 | `GET /api/v1/social/topics/{id}/summary` (no mentions yet) | 200 — `total_mentions: 0`, `is_crisis: false` | |
| D-05 | Manually insert 10 `social_mentions` for the topic (6 `negative`, 4 `neutral`) via DB or fixture | Row count confirmed in DB | |
| D-06 | `GET /api/v1/social/topics/{id}/summary?days=1` | `negative_pct` ≥ 40, `is_crisis: true` | |
| D-07 | `POST /api/v1/social/competitors?name=RivalCo` as `analyst` | 201 | |
| D-08 | `POST /api/v1/social/competitors` as `viewer` | 403 | |
| D-09 | `GET /api/v1/social/competitors` | 200 — `RivalCo` in list | |

---

## E. Security spot-checks

| # | Check | Expected | Pass/Fail |
|---|-------|----------|-----------|
| E-01 | Call any `/api/v1/ai/*` endpoint with an expired JWT | 401 | |
| E-02 | Call `/api/v1/integrations` with Org A token; response should not contain Org B integrations | Only Org A records returned | |
| E-03 | Inspect `audit_logs` table after A-01, A-06, C-01, C-04, C-06, D-01, D-07 | All mutations have audit rows with `actor_id`, `org_id`, `before`/`after` | |
| E-04 | Grep client bundle: `grep -r "ANTHROPIC" apps/web/.next/static` | Zero matches | |

---

## Sign-off

- [ ] All A, B, C, D rows: PASS
- [ ] All E security checks: PASS
- [ ] No High/Critical security findings open

**Approved by:** ____________  **Date:** ____________
