"""Social & competitor intelligence routes."""

from uuid import UUID

from pydantic import BaseModel
from fastapi import APIRouter, Depends, Query

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.services import social as social_svc

router = APIRouter(prefix="/social", tags=["social"])


class TopicCreateRequest(BaseModel):
    name: str
    keywords: list[str] = []


@router.post("/topics", status_code=201,
             dependencies=[Depends(require_role(UserRole.analyst))])
async def create_topic(body: TopicCreateRequest, ctx: AuthCtx, db: DB) -> dict:
    topic = await social_svc.create_topic(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        name=body.name, keywords=body.keywords,
    )
    return {"id": str(topic.id), "name": topic.name}


@router.get("/topics")
async def list_topics(ctx: AuthCtx, db: DB) -> list[dict]:
    topics = await social_svc.list_topics(db=db, org_id=ctx.org_id)
    return [{"id": str(t.id), "name": t.name, "keywords": t.keywords} for t in topics]


@router.get("/topics/{topic_id}/summary")
async def sentiment_summary(
    topic_id: UUID, ctx: AuthCtx, db: DB, days: int = Query(default=7, ge=1, le=90)
) -> dict:
    return await social_svc.get_sentiment_summary(
        db=db, org_id=ctx.org_id, topic_id=topic_id, days=days
    )


@router.post("/competitors", status_code=201,
             dependencies=[Depends(require_role(UserRole.analyst))])
async def create_competitor(name: str, ctx: AuthCtx, db: DB) -> dict:
    competitor = await social_svc.create_competitor(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id, name=name
    )
    return {"id": str(competitor.id), "name": competitor.name}


@router.get("/competitors")
async def list_competitors(ctx: AuthCtx, db: DB) -> list[dict]:
    competitors = await social_svc.list_competitors(db=db, org_id=ctx.org_id)
    return [{"id": str(c.id), "name": c.name, "benchmarks": c.benchmarks} for c in competitors]
