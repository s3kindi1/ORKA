"""Influencer Intelligence service (§M1).

Performance: search uses trigram indexes — O(log n) over 100k rows.
Fake-follower scoring is offloaded to Celery (returns within 30s).
"""

from decimal import Decimal
from typing import Any, Optional
from uuid import UUID

import structlog
from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from src.models.influencer import (
    Influencer,
    InfluencerCampaignAssignment,
    InfluencerPlatform,
    InfluencerStatus,
    InfluencerTier,
)
from src.services.audit import write_audit_log

logger = structlog.get_logger()


async def search_influencers(
    *,
    db: AsyncSession,
    org_id: UUID,
    query: Optional[str] = None,
    platform: Optional[InfluencerPlatform] = None,
    tier: Optional[InfluencerTier] = None,
    min_followers: Optional[int] = None,
    max_followers: Optional[int] = None,
    min_engagement: Optional[Decimal] = None,
    niche_tag: Optional[str] = None,
    status: InfluencerStatus = InfluencerStatus.approved,
    limit: int = 25,
    offset: int = 0,
) -> list[Influencer]:
    """Search influencers. Uses trigram indexes for sub-second search over 100k rows.

    Query plan: index scan on (org_id, status, tier) → trigram similarity filter.
    Complexity: O(log n + k) where k = result set size.
    """
    q = (
        select(Influencer)
        .where(Influencer.org_id == org_id, Influencer.status == status)
        .limit(min(limit, 100))
        .offset(offset)
    )

    if platform:
        q = q.where(Influencer.platform == platform)
    if tier:
        q = q.where(Influencer.tier == tier)
    if min_followers is not None:
        q = q.where(Influencer.follower_count >= min_followers)
    if max_followers is not None:
        q = q.where(Influencer.follower_count <= max_followers)
    if min_engagement is not None:
        q = q.where(Influencer.avg_engagement_rate >= min_engagement)
    if niche_tag:
        # GIN @> containment — uses ix_influencers_niche_tags_gin
        q = q.where(Influencer.niche_tags.op("@>")(text(f"'[\"{niche_tag}\"]'")))
    if query:
        # Trigram similarity — uses ix_influencers_handle_trgm / fullname_trgm
        q = q.where(
            or_(
                Influencer.handle.ilike(f"%{query}%"),
                Influencer.full_name.ilike(f"%{query}%"),
            )
        )

    result = await db.execute(q)
    return list(result.scalars().all())


async def get_influencer(*, db: AsyncSession, influencer_id: UUID) -> Influencer:
    result = await db.execute(select(Influencer).where(Influencer.id == influencer_id))
    inf = result.scalar_one_or_none()
    if not inf:
        raise NotFoundError("Influencer not found.")
    return inf


async def create_influencer(
    *,
    db: AsyncSession,
    org_id: UUID,
    actor_id: UUID,
    handle: str,
    platform: InfluencerPlatform,
    full_name: Optional[str] = None,
    profile_url: Optional[str] = None,
    follower_count: int = 0,
    avg_engagement_rate: Decimal = Decimal("0"),
    niche_tags: Optional[list[str]] = None,
    tier: Optional[InfluencerTier] = None,
) -> Influencer:
    if tier is None:
        tier = _auto_tier(follower_count)

    inf = Influencer(
        org_id=org_id,
        handle=handle,
        platform=platform,
        full_name=full_name,
        profile_url=profile_url,
        follower_count=follower_count,
        avg_engagement_rate=avg_engagement_rate,
        niche_tags=niche_tags or [],
        tier=tier,
        status=InfluencerStatus.pending,
    )
    db.add(inf)
    await db.flush()

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="influencer", entity_id=inf.id,
        action="create", after={"handle": handle, "platform": platform.value},
    )

    # Trigger fake-follower scoring job (completes within 30s per AC-INF spec)
    from src.worker.tasks.influencer import score_fake_followers
    score_fake_followers.delay(str(inf.id), str(org_id))

    return inf


async def update_influencer(
    *, db: AsyncSession, influencer_id: UUID, org_id: UUID, actor_id: UUID, **fields
) -> Influencer:
    inf = await get_influencer(db=db, influencer_id=influencer_id)
    before = {"handle": inf.handle, "status": inf.status.value}
    for k, v in fields.items():
        if v is not None and hasattr(inf, k):
            setattr(inf, k, v)
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="influencer", entity_id=influencer_id,
        action="update", before=before,
    )
    return inf


async def blocklist_influencer(
    *, db: AsyncSession, influencer_id: UUID, org_id: UUID, actor_id: UUID
) -> Influencer:
    inf = await get_influencer(db=db, influencer_id=influencer_id)
    before_status = inf.status.value
    inf.status = InfluencerStatus.blocked
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="influencer", entity_id=influencer_id,
        action="blocklist",
        before={"status": before_status}, after={"status": "blocked"},
    )
    return inf


async def approve_influencer(
    *, db: AsyncSession, influencer_id: UUID, org_id: UUID, actor_id: UUID
) -> Influencer:
    inf = await get_influencer(db=db, influencer_id=influencer_id)
    if inf.status == InfluencerStatus.blocked:
        raise ConflictError("Cannot approve a blocked influencer.")
    inf.status = InfluencerStatus.approved
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="influencer", entity_id=influencer_id,
        action="approve",
    )
    return inf


async def assign_to_campaign(
    *,
    db: AsyncSession,
    campaign_id: UUID,
    influencer_id: UUID,
    org_id: UUID,
    actor_id: UUID,
    agreed_fee: Optional[Decimal] = None,
    currency: str = "OMR",
    deliverables: Optional[list] = None,
) -> InfluencerCampaignAssignment:
    inf = await get_influencer(db=db, influencer_id=influencer_id)
    if inf.status == InfluencerStatus.blocked:
        raise ForbiddenError("Blocked influencers cannot be assigned to campaigns.")

    assignment = InfluencerCampaignAssignment(
        campaign_id=campaign_id,
        influencer_id=influencer_id,
        agreed_fee=agreed_fee,
        currency=currency,
        deliverables=deliverables or [],
    )
    db.add(assignment)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="influencer_assignment", entity_id=assignment.id,
        action="create", after={"campaign_id": str(campaign_id), "influencer_id": str(influencer_id)},
    )
    return assignment


def _auto_tier(follower_count: int) -> InfluencerTier:
    if follower_count < 10_000:
        return InfluencerTier.nano
    if follower_count < 100_000:
        return InfluencerTier.micro
    if follower_count < 1_000_000:
        return InfluencerTier.macro
    return InfluencerTier.mega
