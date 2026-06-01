"""AI gateway Pydantic schemas."""

from pydantic import BaseModel, Field


class AICampaignSummaryRequest(BaseModel):
    campaign_id: str
    additional_context: dict = Field(default_factory=dict)


class AIRecommendationsRequest(BaseModel):
    context: dict = Field(default_factory=dict)


class AIResponse(BaseModel):
    content: str
    task_type: str
    model: str
    confidence: float
    is_ai_generated: bool = True
    provider: str
