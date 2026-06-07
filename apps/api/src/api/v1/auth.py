"""Auth routes — sign-up, sign-in, refresh, logout, MFA, OAuth, password reset, magic link."""

import secrets

from fastapi import APIRouter, Request
from pydantic import BaseModel

from src.config import settings
from src.core.dependencies import DB, AuthCtx
from src.core.exceptions import UnauthorizedError
from src.schemas.auth import (
    ForgotPasswordRequest,
    MagicLinkRequest,
    MFAEnrollResponse,
    MFAVerifyRequest,
    RefreshRequest,
    ResetPasswordRequest,
    SignInRequest,
    SignUpRequest,
    TokenResponse,
)
from src.schemas.common import MessageResponse
from src.schemas.user import UserResponse
from src.services import auth as auth_svc
from src.services import email as email_svc
from src.services import mfa as mfa_svc
from src.services import oauth as oauth_svc

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=TokenResponse, status_code=201)
async def sign_up(body: SignUpRequest, db: DB) -> TokenResponse:
    user, org, access, refresh = await auth_svc.sign_up(
        db=db,
        email=str(body.email),
        password=body.password,
        full_name=body.full_name,
        account_type=body.account_type,
        org_name=body.org_name,
        join_code=body.join_code,
    )
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/signin", response_model=TokenResponse)
async def sign_in(body: SignInRequest, request: Request, db: DB) -> TokenResponse:
    device_info = {
        "user_agent": request.headers.get("user-agent", "")[:256],
        "ip_hash": _hash_ip(request.client.host if request.client else ""),
    }
    access, refresh = await auth_svc.sign_in(
        db=db,
        email=str(body.email),
        password=body.password,
        mfa_code=body.mfa_code,
        device_info=device_info,
    )
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh(body: RefreshRequest, db: DB) -> TokenResponse:
    access, refresh = await auth_svc.refresh_tokens(db=db, refresh_token=body.refresh_token)
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/logout", response_model=MessageResponse)
async def logout(body: RefreshRequest, db: DB) -> MessageResponse:
    await auth_svc.logout(db=db, refresh_token=body.refresh_token)
    return MessageResponse(message="Signed out successfully.")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(body: ForgotPasswordRequest, db: DB) -> MessageResponse:
    token = await auth_svc.initiate_password_reset(db=db, email=str(body.email))
    if token:
        await email_svc.send_password_reset(to=str(body.email), token=token)
    # Always return success to prevent email enumeration
    return MessageResponse(message="If that email is registered, a reset link has been sent.")


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(body: ResetPasswordRequest, db: DB) -> MessageResponse:
    await auth_svc.complete_password_reset(db=db, token=body.token, new_password=body.new_password)
    return MessageResponse(message="Password updated successfully.")


@router.post("/magic-link", response_model=MessageResponse)
async def magic_link_request(body: MagicLinkRequest, db: DB) -> MessageResponse:
    token = await auth_svc.initiate_magic_link(db=db, email=str(body.email))
    if token:
        await email_svc.send_magic_link(to=str(body.email), token=token)
    return MessageResponse(message="If that email is registered, a sign-in link has been sent.")


@router.get("/magic-link/verify", response_model=TokenResponse)
async def magic_link_verify(token: str, db: DB) -> TokenResponse:
    access, refresh = await auth_svc.verify_magic_link(db=db, token=token)
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


# ── MFA ───────────────────────────────────────────────────────────────

@router.post("/mfa/enroll", response_model=MFAEnrollResponse)
async def mfa_enroll(ctx: AuthCtx, db: DB) -> MFAEnrollResponse:
    from sqlalchemy import select
    from src.models.user import User
    result = await db.execute(select(User).where(User.id == ctx.user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise UnauthorizedError()

    secret = mfa_svc.generate_totp_secret()
    uri = mfa_svc.get_totp_uri(secret, user.email)
    qr = mfa_svc.get_totp_qr_data_url(uri)

    # Store secret temporarily (confirmed on /mfa/verify)
    user.mfa_secret = f"pending:{secret}"
    return MFAEnrollResponse(secret=secret, otpauth_uri=uri, qr_code_data_url=qr)


@router.post("/mfa/verify", response_model=MessageResponse)
async def mfa_verify(body: MFAVerifyRequest, ctx: AuthCtx, db: DB) -> MessageResponse:
    from sqlalchemy import select
    from src.models.user import User
    result = await db.execute(select(User).where(User.id == ctx.user_id))
    user = result.scalar_one_or_none()
    if not user or not user.mfa_secret or not user.mfa_secret.startswith("pending:"):
        raise UnauthorizedError("No pending MFA enrollment found.")

    secret = user.mfa_secret.removeprefix("pending:")
    if not mfa_svc.verify_totp(secret, body.code):
        raise UnauthorizedError("Invalid MFA code.")

    user.mfa_secret = secret
    user.mfa_enabled = True
    return MessageResponse(message="MFA enabled successfully.")


@router.post("/mfa/disable", response_model=MessageResponse)
async def mfa_disable(body: MFAVerifyRequest, ctx: AuthCtx, db: DB) -> MessageResponse:
    from sqlalchemy import select
    from src.models.user import User
    result = await db.execute(select(User).where(User.id == ctx.user_id))
    user = result.scalar_one_or_none()
    if not user or not user.mfa_enabled:
        raise UnauthorizedError("MFA is not enabled.")
    if not mfa_svc.verify_totp(user.mfa_secret or "", body.code):
        raise UnauthorizedError("Invalid MFA code.")

    user.mfa_enabled = False
    user.mfa_secret = None
    return MessageResponse(message="MFA disabled.")


# ── OAuth ─────────────────────────────────────────────────────────────

@router.get("/oauth/{provider}")
async def oauth_redirect(provider: str) -> dict:
    state = secrets.token_urlsafe(16)
    url = oauth_svc.get_authorization_url(provider, state)
    return {"authorization_url": url, "state": state}


@router.get("/oauth/{provider}/callback", response_model=TokenResponse)
async def oauth_callback(provider: str, code: str, state: str, db: DB) -> TokenResponse:
    user_info = await oauth_svc.exchange_code_for_user_info(provider, code)

    from sqlalchemy import select
    from src.models.user import User, UserStatus
    from src.models.membership import Membership, UserRole
    from src.models.organization import Organization
    from src.services.auth import _create_session

    # Find or create user
    result = await db.execute(select(User).where(User.email == user_info.email))
    user = result.scalar_one_or_none()

    if not user:
        # Auto-create user + org for first OAuth sign-in
        import re
        slug = re.sub(r"[^a-z0-9-]", "-", user_info.full_name.lower())[:128].strip("-")
        org = Organization(name=f"{user_info.full_name}'s Organisation", slug=slug or "new-org", settings={})
        db.add(org)
        await db.flush()

        user = User(
            email=user_info.email,
            full_name=user_info.full_name,
            avatar_url=user_info.avatar_url,
            status=UserStatus.active,
        )
        db.add(user)
        await db.flush()

        membership = Membership(user_id=user.id, org_id=org.id, role=UserRole.org_admin)
        db.add(membership)
        await db.flush()

    mem_result = await db.execute(select(Membership).where(Membership.user_id == user.id).limit(1))
    membership = mem_result.scalar_one_or_none()
    if not membership:
        raise UnauthorizedError()

    access, refresh, _ = await _create_session(
        db=db, user=user, org_id=membership.org_id, role=membership.role
    )
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


# ── Helpers ───────────────────────────────────────────────────────────

def _hash_ip(ip: str) -> str:
    import hashlib
    return hashlib.sha256(ip.encode()).hexdigest()[:16]
