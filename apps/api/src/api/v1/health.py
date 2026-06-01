from fastapi import APIRouter
from pydantic import BaseModel

from src.services.health import HealthStatus, get_health_status

router = APIRouter()


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str

    model_config = {"from_attributes": True}


@router.get("/health", response_model=HealthResponse, tags=["system"])
async def health_check() -> HealthStatus:
    """Liveness probe. No auth required."""
    return get_health_status()
