"""JWT (RS256) token creation/validation and Argon2id password hashing."""

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from src.config import settings

# Argon2id — OWASP recommended settings
_ph = PasswordHasher(
    time_cost=3,
    memory_cost=65536,  # 64 MiB
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


# ── Password ─────────────────────────────────────────────────────────

def hash_password(plain: str) -> str:
    return _ph.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, plain)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_needs_rehash(hashed: str) -> bool:
    return _ph.check_needs_rehash(hashed)


# ── JWT ──────────────────────────────────────────────────────────────

def _private_key() -> str:
    if not settings.JWT_PRIVATE_KEY:
        raise RuntimeError("JWT_PRIVATE_KEY is not configured")
    return settings.JWT_PRIVATE_KEY


def _public_key() -> str:
    if not settings.JWT_PUBLIC_KEY:
        raise RuntimeError("JWT_PUBLIC_KEY is not configured")
    return settings.JWT_PUBLIC_KEY


def create_access_token(
    user_id: UUID,
    org_id: UUID,
    role: str,
    *,
    expires_minutes: int | None = None,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "org": str(org_id),
        "role": role,
        "type": "access",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, _private_key(), algorithm="RS256")


def create_refresh_token(
    user_id: UUID,
    session_id: UUID,
    *,
    expires_days: int | None = None,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        days=expires_days or settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "sid": str(session_id),
        "type": "refresh",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, _private_key(), algorithm="RS256")


def decode_access_token(token: str) -> dict[str, Any]:
    """Raises jwt.PyJWTError on invalid/expired tokens — never returns partial data."""
    return jwt.decode(token, _public_key(), algorithms=["RS256"])


def decode_refresh_token(token: str) -> dict[str, Any]:
    payload = jwt.decode(token, _public_key(), algorithms=["RS256"])
    if payload.get("type") != "refresh":
        raise jwt.InvalidTokenError("Not a refresh token")
    return payload


# ── Signed one-time tokens (password reset, magic link, invite) ──────

def generate_signed_token() -> tuple[str, str]:
    """Return (raw_token, sha256_hash). Store the hash; send the raw token."""
    raw = secrets.token_urlsafe(32)
    hashed = hashlib.sha256(raw.encode()).hexdigest()
    return raw, hashed


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def hash_refresh_token(raw: str) -> str:
    """SHA-256 hash of a JWT refresh token for storage in sessions table."""
    return hashlib.sha256(raw.encode()).hexdigest()
