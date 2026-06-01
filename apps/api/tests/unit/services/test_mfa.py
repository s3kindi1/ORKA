"""Unit tests for TOTP MFA service."""

import pyotp

from src.services.mfa import (
    generate_totp_secret,
    get_totp_uri,
    verify_totp,
)


def test_generate_secret_is_valid_base32():
    secret = generate_totp_secret()
    assert len(secret) >= 16
    # pyotp accepts it without raising
    totp = pyotp.TOTP(secret)
    assert totp.now()


def test_verify_totp_with_correct_code():
    secret = generate_totp_secret()
    code = pyotp.TOTP(secret).now()
    assert verify_totp(secret, code)


def test_verify_totp_with_wrong_code():
    secret = generate_totp_secret()
    assert not verify_totp(secret, "000000")


def test_verify_totp_with_empty_secret():
    assert not verify_totp("", "123456")


def test_get_totp_uri_contains_email():
    secret = generate_totp_secret()
    uri = get_totp_uri(secret, "user@example.com")
    assert "user%40example.com" in uri or "user@example.com" in uri
    assert "ORKA" in uri
