"""User request/response Pydantic schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from src.models.membership import UserRole
from src.models.user import UserStatus


class UserResponse(BaseModel):
    id: UUID
    email: str
    full_name: str
    avatar_url: str | None
    job_title: str | None
    mfa_enabled: bool
    status: UserStatus
    created_at: datetime
    # Active membership role for the current org (set per-request, not stored on User)
    role: UserRole | None = None

    model_config = {"from_attributes": True}


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    job_title: str | None = Field(default=None, max_length=128)
    avatar_url: str | None = None


class InviteRequest(BaseModel):
    email: EmailStr
    role: UserRole = UserRole.viewer
    department_id: UUID | None = None


class InviteResponse(BaseModel):
    id: UUID
    email: str
    role: UserRole
    expires_at: datetime
    invited_by: UUID | None

    model_config = {"from_attributes": True}


class MembershipResponse(BaseModel):
    id: UUID
    user_id: UUID
    org_id: UUID
    role: UserRole
    created_at: datetime

    model_config = {"from_attributes": True}
