"""User management routes."""

from uuid import UUID

from fastapi import APIRouter, Depends

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.user import InviteRequest, InviteResponse, UserResponse, UserUpdateRequest
from src.services import email as email_svc
from src.services import user as user_svc

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserResponse)
async def get_me(ctx: AuthCtx, db: DB) -> UserResponse:
    user = await user_svc.get_user_by_id(db=db, user_id=ctx.user_id)
    resp = UserResponse.model_validate(user)
    resp.role = ctx.role  # active role for the current org (from JWT, not stored on User)
    return resp


@router.patch("/me", response_model=UserResponse)
async def update_me(body: UserUpdateRequest, ctx: AuthCtx, db: DB) -> UserResponse:
    user = await user_svc.get_user_by_id(db=db, user_id=ctx.user_id)
    updated = await user_svc.update_profile(
        db=db,
        user=user,
        full_name=body.full_name,
        job_title=body.job_title,
        avatar_url=body.avatar_url,
        org_id=ctx.org_id,
        actor_id=ctx.user_id,
    )
    return UserResponse.model_validate(updated)


@router.post(
    "/invite",
    response_model=InviteResponse,
    status_code=201,
    dependencies=[Depends(require_role(UserRole.org_admin))],
)
async def invite_user(body: InviteRequest, ctx: AuthCtx, db: DB) -> InviteResponse:
    from src.services.user import invite_user as _invite
    invite, raw_token = await _invite(
        db=db,
        org_id=ctx.org_id,
        email=str(body.email),
        role=body.role,
        invited_by=ctx.user_id,
        department_id=body.department_id,
    )

    # Load org name for email
    from sqlalchemy import select
    from src.models.organization import Organization
    org_result = await db.execute(select(Organization).where(Organization.id == ctx.org_id))
    org = org_result.scalar_one_or_none()
    org_name = org.name if org else "your organisation"

    from sqlalchemy import select as sel
    from src.models.user import User
    actor_result = await db.execute(sel(User).where(User.id == ctx.user_id))
    actor = actor_result.scalar_one_or_none()
    actor_name = actor.full_name if actor else "A team member"

    await email_svc.send_invite(
        to=str(body.email),
        invited_by=actor_name,
        org_name=org_name,
        token=raw_token,
    )
    return InviteResponse(
        id=invite.id,
        email=invite.email,
        role=invite.role,
        expires_at=invite.expires_at,
        invited_by=invite.invited_by,
    )


@router.post("/invite/accept", response_model=dict)
async def accept_invite(token: str, full_name: str, password: str, db: DB) -> dict:
    user, access, refresh = await user_svc.accept_invite(
        db=db, token=token, full_name=full_name, password=password
    )
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer"}


@router.patch(
    "/{user_id}/suspend",
    response_model=MessageResponse,
    dependencies=[Depends(require_role(UserRole.org_admin))],
)
async def suspend_user(user_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await user_svc.suspend_user(db=db, user_id=user_id, org_id=ctx.org_id, actor_id=ctx.user_id)
    return MessageResponse(message="User suspended.")


@router.delete(
    "/{user_id}",
    response_model=MessageResponse,
    dependencies=[Depends(require_role(UserRole.org_admin))],
)
async def delete_user(user_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await user_svc.delete_user(db=db, user_id=user_id, org_id=ctx.org_id, actor_id=ctx.user_id)
    return MessageResponse(message="User deleted.")
