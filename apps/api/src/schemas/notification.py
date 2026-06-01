from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.notification import NotificationCategory, NotificationPriority


class NotificationResponse(BaseModel):
    id: UUID
    org_id: UUID
    user_id: Optional[UUID]
    type: str
    category: NotificationCategory
    title: str
    body: str
    action_url: Optional[str]
    priority: NotificationPriority
    is_read: bool
    created_at: datetime
    read_at: Optional[datetime]

    model_config = {"from_attributes": True}


class NotificationPreferencesUpdate(BaseModel):
    preferences: dict = Field(
        default_factory=dict,
        description="Map of category -> {in_app: bool, email: bool}",
    )
    quiet_hours_start: Optional[str] = Field(
        default=None, description="HH:MM format"
    )
    quiet_hours_end: Optional[str] = Field(
        default=None, description="HH:MM format"
    )


class BroadcastRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    body: str = Field(min_length=1)
    category: NotificationCategory = NotificationCategory.system
    priority: NotificationPriority = NotificationPriority.medium
    action_url: Optional[str] = None
