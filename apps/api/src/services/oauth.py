"""OAuth2 service for Google, Microsoft, and LinkedIn social login."""

from dataclasses import dataclass

import httpx
import structlog

from src.config import settings
from src.core.exceptions import UnauthorizedError

logger = structlog.get_logger()

_PROVIDERS: dict[str, dict] = {
    "google": {
        "auth_url": "https://accounts.google.com/o/oauth2/v2/auth",
        "token_url": "https://oauth2.googleapis.com/token",
        "userinfo_url": "https://openidconnect.googleapis.com/v1/userinfo",
        "scopes": "openid email profile",
        "client_id_setting": "GOOGLE_CLIENT_ID",
        "client_secret_setting": "GOOGLE_CLIENT_SECRET",
    },
    "microsoft": {
        "auth_url": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        "token_url": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        "userinfo_url": "https://graph.microsoft.com/v1.0/me",
        "scopes": "openid email profile User.Read",
        "client_id_setting": "MICROSOFT_CLIENT_ID",
        "client_secret_setting": "MICROSOFT_CLIENT_SECRET",
    },
    "linkedin": {
        "auth_url": "https://www.linkedin.com/oauth/v2/authorization",
        "token_url": "https://www.linkedin.com/oauth/v2/accessToken",
        "userinfo_url": "https://api.linkedin.com/v2/userinfo",
        "scopes": "openid email profile",
        "client_id_setting": "LINKEDIN_CLIENT_ID",
        "client_secret_setting": "LINKEDIN_CLIENT_SECRET",
    },
}


@dataclass
class OAuthUserInfo:
    provider: str
    provider_user_id: str
    email: str
    full_name: str
    avatar_url: str | None


def get_authorization_url(provider: str, state: str) -> str:
    cfg = _get_provider_config(provider)
    redirect_uri = f"{settings.APP_DOMAIN}/api/v1/auth/oauth/{provider}/callback"
    params = {
        "client_id": cfg["client_id"],
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": cfg["scopes"],
        "state": state,
        "access_type": "offline",
    }
    from urllib.parse import urlencode
    return f"{cfg['auth_url']}?{urlencode(params)}"


async def exchange_code_for_user_info(
    provider: str, code: str
) -> OAuthUserInfo:
    cfg = _get_provider_config(provider)
    redirect_uri = f"{settings.APP_DOMAIN}/api/v1/auth/oauth/{provider}/callback"

    async with httpx.AsyncClient(timeout=10) as client:
        # Exchange code for tokens
        token_resp = await client.post(
            cfg["token_url"],
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
            },
        )
        if token_resp.status_code != 200:
            raise UnauthorizedError("OAuth token exchange failed.")
        tokens = token_resp.json()
        access_token = tokens.get("access_token")

        # Fetch user info
        user_resp = await client.get(
            cfg["userinfo_url"],
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if user_resp.status_code != 200:
            raise UnauthorizedError("Could not fetch OAuth user info.")

        return _parse_user_info(provider, user_resp.json())


def _get_provider_config(provider: str) -> dict:
    if provider not in _PROVIDERS:
        raise UnauthorizedError(f"Unknown OAuth provider: {provider}")
    cfg = _PROVIDERS[provider]
    client_id = getattr(settings, cfg["client_id_setting"], "")
    client_secret = getattr(settings, cfg["client_secret_setting"], "")
    if not client_id or not client_secret:
        raise UnauthorizedError(f"OAuth provider '{provider}' is not configured.")
    return {**cfg, "client_id": client_id, "client_secret": client_secret}


def _parse_user_info(provider: str, data: dict) -> OAuthUserInfo:
    if provider == "google":
        return OAuthUserInfo(
            provider=provider,
            provider_user_id=data["sub"],
            email=data["email"],
            full_name=data.get("name", ""),
            avatar_url=data.get("picture"),
        )
    elif provider == "microsoft":
        return OAuthUserInfo(
            provider=provider,
            provider_user_id=data["id"],
            email=data.get("mail") or data.get("userPrincipalName", ""),
            full_name=data.get("displayName", ""),
            avatar_url=None,
        )
    elif provider == "linkedin":
        return OAuthUserInfo(
            provider=provider,
            provider_user_id=data["sub"],
            email=data.get("email", ""),
            full_name=data.get("name", ""),
            avatar_url=data.get("picture"),
        )
    raise UnauthorizedError(f"Cannot parse user info for provider: {provider}")
