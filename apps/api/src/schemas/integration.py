from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel

from src.models.integration import IntegrationProvider, IntegrationStatus, SyncJobStatus


class IntegrationConnectRequest(BaseModel):
    provider: IntegrationProvider
    credentials: dict   # OAuth tokens / API keys — stored encrypted
    config: dict = {}   # account_id, property_id, etc.


class IntegrationResponse(BaseModel):
    id: UUID
    org_id: UUID
    provider: IntegrationProvider
    status: IntegrationStatus
    config: dict
    last_synced_at: Optional[datetime]

    model_config = {"from_attributes": True}


class SyncLogResponse(BaseModel):
    id: UUID
    integration_id: UUID
    status: SyncJobStatus
    records_synced: int
    error_detail: Optional[str]
    completed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}
