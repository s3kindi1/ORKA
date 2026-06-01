# Phase 2 Manual QA Checklist

> Run against the full Docker stack (`docker compose up --build`).
> All items must pass before approving Phase 2.

## Prerequisites
```bash
cp .env.example .env   # fill JWT_PRIVATE_KEY + JWT_PUBLIC_KEY (or use dev placeholders)
docker compose up --build
# Sign up first, capture TOKEN:
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"qa@example.com","password":"QaPass123","full_name":"QA User","org_name":"QA Org"}' \
  | jq -r '.access_token')
```

## 1. Org Settings

| # | Action | Expected | Pass |
|---|---|---|---|
| 1.1 | `GET /api/v1/settings` with valid token | Returns current settings dict | ☐ |
| 1.2 | `PATCH /api/v1/settings` `{"theme":"dark","language":"en"}` | Returns updated settings | ☐ |
| 1.3 | `PATCH /api/v1/settings` with an invalid color `{"branding":{"primary_color":"red"}}` | 422 ValidationError | ☐ |
| 1.4 | Same request as analyst token | 403 Forbidden | ☐ |

## 2. Campaign Management

| # | Action | Expected | Pass |
|---|---|---|---|
| 2.1 | `POST /api/v1/campaigns` with manager token | 201 + campaign in `draft` status | ☐ |
| 2.2 | `POST /api/v1/campaigns/{id}/transition` `{"status":"pending_approval"}` | Campaign moves to `pending_approval` | ☐ |
| 2.3 | Approve as org_admin (different user) | Campaign moves to `approved`; `approved_by` set | ☐ |
| 2.4 | Approve as the creator (same user) | 403 — creator cannot self-approve | ☐ |
| 2.5 | Attempt `draft → live` (skipping approval) | 409 ConflictError | ☐ |
| 2.6 | `GET /api/v1/campaigns` | Returns list of org's campaigns only | ☐ |
| 2.7 | viewer tries `POST /api/v1/campaigns` | 403 | ☐ |

## 3. Budget Module

| # | Action | Expected | Pass |
|---|---|---|---|
| 3.1 | `POST /api/v1/budgets` `{"name":"Q1","total_amount":10000}` | 201, status `draft` | ☐ |
| 3.2 | `POST /api/v1/budgets/{id}/approve` with finance token | Status → `approved` | ☐ |
| 3.3 | `POST /api/v1/budgets/{id}/allocate` `{"amount":5000}` | `allocated_amount` = 5000 | ☐ |
| 3.4 | Allocate another 6000 (would exceed 10000) | 409 — over-allocation blocked | ☐ |
| 3.5 | Allocate exactly the remaining amount | Succeeds, `remaining` = 0 | ☐ |
| 3.6 | `POST /api/v1/budgets/{id}/vendor-costs` | Cost added, `actual_spend` updated | ☐ |
| 3.7 | Allocate 8000+ (crosses 80% threshold) | Budget-threshold notification appears in `/notifications` within ~10s | ☐ |

## 4. Notification Centre

| # | Action | Expected | Pass |
|---|---|---|---|
| 4.1 | `GET /api/v1/notifications` | Returns notification list | ☐ |
| 4.2 | `GET /api/v1/notifications/unread-count` | Returns `{"count": N}` | ☐ |
| 4.3 | `PATCH /api/v1/notifications/{id}/read` | `is_read` = true; count decrements | ☐ |
| 4.4 | `POST /api/v1/notifications/read-all` | All unread cleared | ☐ |
| 4.5 | Open SSE stream: `curl -N -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/notifications/stream` | Receives `event: ping\ndata: connected` immediately | ☐ |
| 4.6 | Trigger a campaign approval while stream is open | `event: notification` arrives < 3s | ☐ |
| 4.7 | `POST /api/v1/notifications/broadcast` as org_admin | Notification appears for all org users | ☐ |
| 4.8 | Broadcast as manager | 403 | ☐ |

## 5. Cross-org isolation

| # | Action | Expected | Pass |
|---|---|---|---|
| 5.1 | Sign up as a second user creating a different org | Separate `access_token` for org B | ☐ |
| 5.2 | GET campaigns with org B token | Empty list (org A campaigns not visible) | ☐ |
| 5.3 | GET notifications with org B token | Empty (org A notifications not visible) | ☐ |

---

## Sign-off

| Reviewer | Date | Outcome |
|---|---|---|
| | | ☐ All items passed — Phase 2 approved |
| | | ☐ Items failed — see notes |

**Notes:**
