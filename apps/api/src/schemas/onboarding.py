from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel

from src.models.onboarding import OnboardingStatus


class OnboardingProgressResponse(BaseModel):
    user_id: UUID
    checklist_id: UUID
    completed_steps: list
    skipped_steps: list
    current_step: Optional[str]
    status: OnboardingStatus
    started_at: Optional[datetime]
    completed_at: Optional[datetime]

    model_config = {"from_attributes": True}


class StepActionRequest(BaseModel):
    step_id: str


class TourResponse(BaseModel):
    id: UUID
    page_key: str
    steps: list
    version: int

    model_config = {"from_attributes": True}
