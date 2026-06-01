"""Async email service using aiosmtplib (Mailhog locally, real SMTP in prod)."""

import aiosmtplib
import structlog
from email.message import EmailMessage

from src.config import settings

logger = structlog.get_logger()


async def _send(*, to: str, subject: str, html_body: str) -> None:
    msg = EmailMessage()
    msg["From"] = f"{settings.MAIL_FROM_NAME} <{settings.MAIL_FROM}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content("Please view this email in an HTML-capable client.")
    msg.add_alternative(html_body, subtype="html")

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.MAIL_HOST,
            port=settings.MAIL_PORT,
            use_tls=settings.MAIL_TLS,
            username=settings.MAIL_USERNAME or None,
            password=settings.MAIL_PASSWORD or None,
        )
        logger.info("email.sent", to=to, subject=subject)
    except Exception as exc:
        # Log but don't raise — email failure should not abort the request
        logger.error("email.failed", to=to, subject=subject, error=str(exc))


async def send_password_reset(*, to: str, token: str) -> None:
    link = f"{settings.APP_DOMAIN}/reset-password?token={token}"
    await _send(
        to=to,
        subject="Reset your ORKA password",
        html_body=f"""
        <p>You requested a password reset. Click the link below to set a new password.</p>
        <p><a href="{link}">Reset Password</a></p>
        <p>This link expires in 1 hour and can only be used once.</p>
        <p>If you did not request this, please ignore this email.</p>
        """,
    )


async def send_magic_link(*, to: str, token: str) -> None:
    link = f"{settings.APP_DOMAIN}/auth/magic?token={token}"
    await _send(
        to=to,
        subject="Your ORKA sign-in link",
        html_body=f"""
        <p>Click the link below to sign in to ORKA. This link is valid for 15 minutes.</p>
        <p><a href="{link}">Sign In</a></p>
        <p>If you did not request this, please ignore this email.</p>
        """,
    )


async def send_invite(*, to: str, invited_by: str, org_name: str, token: str) -> None:
    link = f"{settings.APP_DOMAIN}/invite?token={token}"
    await _send(
        to=to,
        subject=f"You've been invited to {org_name} on ORKA",
        html_body=f"""
        <p>{invited_by} has invited you to join <strong>{org_name}</strong> on the ORKA platform.</p>
        <p><a href="{link}">Accept Invitation</a></p>
        <p>This invitation expires in 48 hours.</p>
        """,
    )
