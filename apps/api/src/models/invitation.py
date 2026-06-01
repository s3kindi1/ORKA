from datetime import datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base, TimestampMixin, UUIDPrimaryKey
from src.models.membership import UserRole

from sqlalchemy import Enum as SAEnum  # noqa: E402 — needed after circular-safe imports


class Invitation(Base, UUIDPrimaryKey, TimestampMixin):
    """Single-use, time-limited organisation invite."""

    __tablename__ = "invitations"

    org_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # email stored as Text; uniqueness enforced by application logic (not DB constraint,
    # since the same email can be re-invited after accepting or expiry)
    email: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    role: Mapped[UserRole] = mapped_column(
        SAEnum(UserRole, name="user_role", create_constraint=False, native_enum=True),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    invited_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    accepted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def is_valid(self) -> bool:
        from datetime import timezone
        return self.accepted_at is None and self.expires_at > datetime.now(timezone.utc)
