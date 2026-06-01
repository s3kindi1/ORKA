import enum
from typing import Optional
from uuid import UUID

from sqlalchemy import Enum as SAEnum, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey


class UserRole(str, enum.Enum):
    super_admin = "super_admin"
    org_admin = "org_admin"
    manager = "manager"
    analyst = "analyst"
    finance = "finance"
    viewer = "viewer"


# Role hierarchy — higher index = more permissions
ROLE_HIERARCHY: list[UserRole] = [
    UserRole.viewer,
    UserRole.finance,
    UserRole.analyst,
    UserRole.manager,
    UserRole.org_admin,
    UserRole.super_admin,
]


def role_level(role: UserRole) -> int:
    return ROLE_HIERARCHY.index(role)


def has_minimum_role(user_role: UserRole, minimum: UserRole) -> bool:
    return role_level(user_role) >= role_level(minimum)


class Membership(Base, UUIDPrimaryKey, TimestampMixin):
    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("user_id", "org_id", name="uq_membership_user_org"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role", native_enum=True),
        nullable=False,
        index=True,
    )
    department_id: Mapped[Optional[UUID]] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
    )

    # relationships
    user: Mapped["User"] = relationship("User", back_populates="memberships")  # type: ignore[name-defined]
    organization: Mapped["Organization"] = relationship("Organization", back_populates="memberships")  # type: ignore[name-defined]

    def __repr__(self) -> str:
        return f"<Membership user={self.user_id} org={self.org_id} role={self.role}>"
