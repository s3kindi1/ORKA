import enum
from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import Enum as SAEnum, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class OrgPlan(str, enum.Enum):
    free = "free"
    pro = "pro"
    enterprise = "enterprise"


class Organization(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "organizations"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    # Human-friendly code used by team members to join this workspace at sign-up.
    join_code: Mapped[Optional[str]] = mapped_column(
        String(16), unique=True, index=True, nullable=True
    )
    plan: Mapped[OrgPlan] = mapped_column(
        SAEnum(OrgPlan, name="org_plan", native_enum=True),
        default=OrgPlan.free,
        nullable=False,
    )
    # JSON-Schema validated on write — branding, theme, language, timezone
    settings: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    # relationships (back-populated in child models)
    memberships: Mapped[list["Membership"]] = relationship(  # type: ignore[name-defined]
        "Membership", back_populates="organization", cascade="all, delete-orphan"
    )
    departments: Mapped[list["Department"]] = relationship(  # type: ignore[name-defined]
        "Department", back_populates="organization", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Organization id={self.id} slug={self.slug}>"
