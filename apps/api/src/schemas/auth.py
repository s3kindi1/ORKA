"""Auth request/response Pydantic schemas."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class SignUpRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)
    # "admin" creates a new workspace; "member" joins an existing one by code.
    account_type: Literal["admin", "member"] = "admin"
    org_name: str | None = Field(default=None, max_length=255)
    join_code: str | None = Field(default=None, max_length=16)

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if not any(c.isupper() for c in v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one digit")
        return v

    @model_validator(mode="after")
    def require_org_or_code(self) -> "SignUpRequest":
        if self.account_type == "admin":
            if not (self.org_name and self.org_name.strip()):
                raise ValueError("org_name is required to create a workspace")
        else:
            if not (self.join_code and self.join_code.strip()):
                raise ValueError("join_code is required to join a workspace")
        return self


class SignInRequest(BaseModel):
    email: EmailStr
    password: str
    mfa_code: str | None = Field(default=None, min_length=6, max_length=8)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if not any(c.isupper() for c in v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one digit")
        return v


class MagicLinkRequest(BaseModel):
    email: EmailStr


class MFAEnrollResponse(BaseModel):
    secret: str
    otpauth_uri: str
    qr_code_data_url: str  # base64 PNG


class MFAVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class OAuthCallbackRequest(BaseModel):
    code: str
    state: str
    provider: str
