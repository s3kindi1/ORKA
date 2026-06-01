"""Org settings service with JSON Schema validation."""

from uuid import UUID

import jsonschema
import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.exceptions import ValidationError
from src.models.organization import Organization
from src.services.audit import write_audit_log

logger = structlog.get_logger()

# JSON Schema for organisations.settings JSONB — prevents injection via config
_ORG_SETTINGS_SCHEMA: dict = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "branding": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "logo_url": {"type": "string", "maxLength": 2048},
                "primary_color": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
                "secondary_color": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
            },
        },
        "theme": {"type": "string", "enum": ["light", "dark", "system"]},
        "language": {"type": "string", "maxLength": 10},
        "timezone": {"type": "string", "maxLength": 64},
        "notifications_enabled": {"type": "boolean"},
        "email_notifications_enabled": {"type": "boolean"},
    },
}


def _validate_settings(patch: dict) -> None:
    try:
        jsonschema.validate(patch, _ORG_SETTINGS_SCHEMA)
    except jsonschema.ValidationError as exc:
        raise ValidationError(f"Invalid settings: {exc.message}")


async def get_settings(*, db: AsyncSession, org_id: UUID) -> dict:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    return org.settings if org else {}


async def update_settings(
    *, db: AsyncSession, org_id: UUID, actor_id: UUID, patch: dict
) -> dict:
    """Merge-patch org settings after JSON Schema validation."""
    _validate_settings(patch)

    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        from src.core.exceptions import NotFoundError
        raise NotFoundError()

    before = dict(org.settings)
    org.settings = {**org.settings, **patch}

    await write_audit_log(
        db=db, org_id=org_id, actor_id=actor_id,
        entity_type="org_settings", entity_id=org_id,
        action="update", before=before, after=org.settings,
    )
    return org.settings
