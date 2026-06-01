"""Unit tests for JWT and password utilities."""

import time
from uuid import uuid4

import jwt
import pytest

from src.core.security import (
    create_access_token,
    create_refresh_token,
    decode_access_token,
    decode_refresh_token,
    generate_signed_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)


def test_hash_and_verify_password():
    plain = "MySecret123"
    hashed = hash_password(plain)
    assert hashed != plain
    assert verify_password(plain, hashed)


def test_wrong_password_fails():
    hashed = hash_password("CorrectHorse1")
    assert not verify_password("wrongpassword", hashed)


def test_create_and_decode_access_token():
    uid = uuid4()
    oid = uuid4()
    token = create_access_token(uid, oid, "org_admin")
    payload = decode_access_token(token)
    assert payload["sub"] == str(uid)
    assert payload["org"] == str(oid)
    assert payload["role"] == "org_admin"
    assert payload["type"] == "access"


def test_expired_access_token_raises():
    uid = uuid4()
    oid = uuid4()
    token = create_access_token(uid, oid, "viewer", expires_minutes=-1)
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(token)


def test_create_and_decode_refresh_token():
    uid = uuid4()
    sid = uuid4()
    token = create_refresh_token(uid, sid)
    payload = decode_refresh_token(token)
    assert payload["sub"] == str(uid)
    assert payload["sid"] == str(sid)
    assert payload["type"] == "refresh"


def test_access_token_cannot_be_used_as_refresh():
    uid = uuid4()
    oid = uuid4()
    access = create_access_token(uid, oid, "manager")
    with pytest.raises(jwt.InvalidTokenError):
        decode_refresh_token(access)


def test_generate_signed_token_produces_different_values():
    raw1, hash1 = generate_signed_token()
    raw2, hash2 = generate_signed_token()
    assert raw1 != raw2
    assert hash1 != hash2


def test_hash_refresh_token_is_deterministic():
    raw = "some-refresh-jwt"
    assert hash_refresh_token(raw) == hash_refresh_token(raw)
