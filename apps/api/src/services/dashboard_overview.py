"""Dashboard overview aggregation (§M4).

Server-side assembly of the org dashboard: campaign KPIs, budget summary
(org + per-space), and a 6-month cumulative campaign-activity series. Keeps the
frontend to a single call instead of aggregating several endpoints client-side.
"""

from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models.campaign import Campaign, CampaignStatus
from src.models.space import Space
from src.services import space as space_svc


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _monthly_activity(rows: list[tuple[datetime | None, datetime | None]]) -> list[dict]:
    """Cumulative campaigns created / approved at the end of each of the last 6 months."""
    now = datetime.now(timezone.utc)
    out: list[dict] = []
    for i in range(5, -1, -1):
        y, m = now.year, now.month - i
        while m <= 0:
            m += 12
            y -= 1
        ny, nm = (y, m + 1) if m < 12 else (y + 1, 1)
        end = datetime(ny, nm, 1, tzinfo=timezone.utc)
        label = datetime(y, m, 1).strftime("%b")
        created = sum(1 for c, _a in rows if (cc := _aware(c)) is not None and cc < end)
        approved = sum(1 for _c, a in rows if (aa := _aware(a)) is not None and aa < end)
        out.append({"month": label, "created": created, "approved": approved})
    return out


async def overview(*, db: AsyncSession, org_id: UUID) -> dict:
    # Campaign status counts
    res = await db.execute(
        select(Campaign.status, func.count())
        .where(Campaign.org_id == org_id)
        .group_by(Campaign.status)
    )
    counts: dict[str, int] = {s.value: 0 for s in CampaignStatus}
    for status, n in res.all():
        counts[status.value] = int(n)
    counts["total"] = sum(counts[s.value] for s in CampaignStatus)

    # Budget summary (reuse the space-level overview aggregation)
    budget = await space_svc.budget_overview(db=db, org_id=org_id)
    org_total = budget["org_total"]
    org_spent = budget["org_spent"]
    util = round(float(org_spent / org_total * 100), 1) if org_total else 0.0

    # Campaign activity — monthly cumulative from real timestamps
    rows = (
        await db.execute(
            select(Campaign.created_at, Campaign.approved_at).where(Campaign.org_id == org_id)
        )
    ).all()
    activity = _monthly_activity([(r[0], r[1]) for r in rows])

    # Active (non-archived) spaces
    spaces_count = (
        await db.execute(
            select(func.count())
            .select_from(Space)
            .where(Space.org_id == org_id, Space.archived_at.is_(None))
        )
    ).scalar() or 0

    return {
        "campaigns": counts,
        "budget": {
            "total": org_total,
            "allocated": budget["org_allocated"],
            "spent": org_spent,
            "utilization_pct": util,
            "spaces": budget["spaces"],
        },
        "activity": activity,
        "spaces_count": int(spaces_count),
    }
