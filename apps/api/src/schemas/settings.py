from typing import Optional

from pydantic import BaseModel, Field


class BrandingSettings(BaseModel):
    logo_url: Optional[str] = None
    primary_color: Optional[str] = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    secondary_color: Optional[str] = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class OrgSettingsUpdate(BaseModel):
    branding: Optional[BrandingSettings] = None
    theme: Optional[str] = Field(default=None, pattern=r"^(light|dark|system)$")
    language: Optional[str] = Field(default=None, max_length=10)
    timezone: Optional[str] = Field(default=None, max_length=64)
    notifications_enabled: Optional[bool] = None
    email_notifications_enabled: Optional[bool] = None


class OrgSettingsResponse(BaseModel):
    branding: Optional[dict] = None
    theme: Optional[str] = None
    language: Optional[str] = None
    timezone: Optional[str] = None
    notifications_enabled: bool = True
    email_notifications_enabled: bool = True
