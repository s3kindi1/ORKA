"""Social intelligence service — listening, sentiment, share-of-voice, crisis detection."""

from decimal import Decimal
from typing import Optional
from uuid import UUID

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import NotFoundError
from src.models.social import (
    CompetitorProfile,
    ListeningTopic,
    SentimentLabel,
    SocialMention,
    SocialPlatform,
)
from src.services.audit import write_audit_log

logger = structlog.get_logger()

_CRISIS_THRESHOLD = 0.40   # if ≥40% of recent mentions are negative → crisis alert


async def create_topic(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID, name: str, keywords: list[str]
) -> ListeningTopic:
    topic = ListeningTopic(org_id=org_id, name=name, keywords=keywords)
    db.add(topic)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="listening_topic", entity_id=topic.id,
        action="create", after={"name": name, "keywords": keywords},
    )
    return topic


async def list_topics(*, db: AsyncSession, org_id: UUID) -> list[ListeningTopic]:
    result = await db.execute(
        select(ListeningTopic).where(ListeningTopic.org_id == org_id, ListeningTopic.is_active.is_(True))
    )
    return list(result.scalars().all())


async def get_sentiment_summary(
    *, db: AsyncSession, org_id: UUID, topic_id: UUID, days: int = 7
) -> dict:
    """Return sentiment distribution + share-of-voice per platform for the last N days."""
    from sqlalchemy import and_, case
    from datetime import timedelta, timezone
    from datetime import datetime

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    # Total per sentiment
    sentiment_result = await db.execute(
        select(SocialMention.sentiment, func.count().label("cnt"))
        .where(
            SocialMention.org_id == org_id,
            SocialMention.topic_id == topic_id,
            SocialMention.created_at >= cutoff,
        )
        .group_by(SocialMention.sentiment)
    )
    sentiment_counts: dict[str, int] = {row.sentiment.value: row.cnt for row in sentiment_result}

    # Share of voice per platform (total reach)
    sov_result = await db.execute(
        select(SocialMention.platform, func.sum(SocialMention.reach).label("total_reach"))
        .where(
            SocialMention.org_id == org_id,
            SocialMention.topic_id == topic_id,
            SocialMention.created_at >= cutoff,
        )
        .group_by(SocialMention.platform)
    )
    share_of_voice: dict[str, int] = {row.platform.value: int(row.total_reach or 0) for row in sov_result}

    total = sum(sentiment_counts.values())
    negative_pct = (sentiment_counts.get("negative", 0) + sentiment_counts.get("crisis", 0)) / max(total, 1)
    is_crisis = negative_pct >= _CRISIS_THRESHOLD

    return {
        "topic_id": str(topic_id),
        "days": days,
        "total_mentions": total,
        "sentiment": sentiment_counts,
        "share_of_voice": share_of_voice,
        "is_crisis": is_crisis,
        "negative_pct": round(negative_pct * 100, 1),
    }


async def ingest_mention(
    *,
    db: AsyncSession,
    org_id: UUID,
    topic_id: UUID,
    platform: SocialPlatform,
    content_snippet: Optional[str],
    sentiment: SentimentLabel,
    sentiment_score: Optional[Decimal],
    reach: int = 0,
    engagement: int = 0,
    author_handle: Optional[str] = None,
    url: Optional[str] = None,
    external_id: Optional[str] = None,
) -> SocialMention:
    mention = SocialMention(
        org_id=org_id,
        topic_id=topic_id,
        platform=platform,
        external_id=external_id,
        author_handle=author_handle,
        content_snippet=content_snippet,
        url=url,
        sentiment=sentiment,
        sentiment_score=sentiment_score,
        reach=reach,
        engagement=engagement,
    )
    db.add(mention)
    await db.flush()

    # Fire crisis notification if threshold crossed
    if sentiment == SentimentLabel.crisis or sentiment == SentimentLabel.negative:
        from src.worker.tasks.social import check_crisis_threshold
        check_crisis_threshold.delay(str(topic_id), str(org_id))

    return mention


# ── Competitor intelligence ───────────────────────────────────────────

async def create_competitor(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID, name: str,
    website: Optional[str] = None, social_handles: Optional[dict] = None,
) -> CompetitorProfile:
    competitor = CompetitorProfile(
        org_id=org_id, name=name, website=website, social_handles=social_handles or {}
    )
    db.add(competitor)
    await db.flush()
    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="competitor", entity_id=competitor.id,
        action="create", after={"name": name},
    )
    return competitor


async def list_competitors(*, db: AsyncSession, org_id: UUID) -> list[CompetitorProfile]:
    result = await db.execute(
        select(CompetitorProfile).where(CompetitorProfile.org_id == org_id)
    )
    return list(result.scalars().all())
