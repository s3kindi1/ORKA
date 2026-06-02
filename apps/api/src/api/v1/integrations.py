"""Platform integration routes — connect, sync, status."""

from uuid import UUID

from fastapi import APIRouter, Depends

from src.core.dependencies import DB, AuthCtx, require_role
from src.models.membership import UserRole
from src.schemas.common import MessageResponse
from src.schemas.integration import IntegrationConnectRequest, IntegrationResponse, SyncLogResponse
from src.services import integration as int_svc

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("", response_model=list[IntegrationResponse])
async def list_integrations(ctx: AuthCtx, db: DB) -> list[IntegrationResponse]:
    integrations = await int_svc.list_integrations(db=db, org_id=ctx.org_id)
    return [IntegrationResponse.model_validate(i) for i in integrations]


@router.post("", response_model=IntegrationResponse, status_code=201,
             dependencies=[Depends(require_role(UserRole.org_admin))])
async def connect_integration(
    body: IntegrationConnectRequest, ctx: AuthCtx, db: DB
) -> IntegrationResponse:
    integration = await int_svc.connect_integration(
        db=db, org_id=ctx.org_id, actor_id=ctx.user_id,
        provider=body.provider, credentials=body.credentials, config=body.config,
    )
    return IntegrationResponse.model_validate(integration)


@router.post("/{integration_id}/sync", status_code=202)
async def trigger_sync(integration_id: UUID, ctx: AuthCtx, db: DB) -> dict:
    """Enqueue a background sync. Returns 202 + sync log ID to poll."""
    log = await int_svc.trigger_sync(db=db, integration_id=integration_id, org_id=ctx.org_id)
    return {"message": "Sync enqueued.", "sync_log_id": str(log.id)}


@router.get("/sync-logs/{log_id}", response_model=SyncLogResponse)
async def get_sync_log(log_id: UUID, ctx: AuthCtx, db: DB) -> SyncLogResponse:
    log = await int_svc.get_sync_log(db=db, log_id=log_id)
    return SyncLogResponse.model_validate(log)


@router.delete("/{integration_id}", response_model=MessageResponse,
               dependencies=[Depends(require_role(UserRole.org_admin))])
async def disconnect_integration(integration_id: UUID, ctx: AuthCtx, db: DB) -> MessageResponse:
    await int_svc.disconnect_integration(
        db=db, integration_id=integration_id,
        org_id=ctx.org_id, actor_id=ctx.user_id,
    )
    return MessageResponse(message="Integration disconnected.")
