"""AI gateway routes — summaries, recommendations.

All AI outputs are labelled 'AI-generated' with a confidence indicator.
Provider key never leaves the server — never in NEXT_PUBLIC_ or client code.
"""

from fastapi import APIRouter

from src.core.dependencies import DB, AuthCtx
from src.schemas.ai import AIRecommendationsRequest, AIResponse
from src.services import ai_gateway as ai_svc

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/campaigns/{campaign_id}/summary", response_model=AIResponse)
async def campaign_summary(campaign_id: str, ctx: AuthCtx, db: DB) -> AIResponse:
    """Generate an AI summary for a campaign. Rate-limited 20/min/org."""
    from sqlalchemy import select
    from src.models.campaign import Campaign
    from uuid import UUID

    result = await db.execute(select(Campaign).where(Campaign.id == UUID(campaign_id)))
    campaign = result.scalar_one_or_none()
    campaign_data = {
        "name": campaign.name if campaign else campaign_id,
        "status": campaign.status.value if campaign else "unknown",
        "objective": campaign.objective if campaign else None,
    }

    resp = await ai_svc.generate_campaign_summary(
        org_id=ctx.org_id,
        campaign_name=campaign_data["name"],
        campaign_data=campaign_data,
    )
    return AIResponse(
        content=resp.content,
        task_type=resp.task_type.value,
        model=resp.model,
        confidence=resp.confidence,
        is_ai_generated=resp.is_ai_generated,
        provider=resp.provider,
    )


@router.post("/recommendations", response_model=AIResponse)
async def recommendations(body: AIRecommendationsRequest, ctx: AuthCtx) -> AIResponse:
    """Generate AI recommendations based on provided context."""
    resp = await ai_svc.generate_recommendations(
        org_id=ctx.org_id, context=body.context
    )
    return AIResponse(
        content=resp.content,
        task_type=resp.task_type.value,
        model=resp.model,
        confidence=resp.confidence,
        is_ai_generated=resp.is_ai_generated,
        provider=resp.provider,
    )
