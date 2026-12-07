import logging
import os
from pathlib import Path
from typing import Literal

import httpx
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)
_WORKSPACE_ROLES = frozenset({"owner", "staff"})


class AuthenticatedUser(BaseModel):
    id: str
    email: str | None = None
    workspace_role: Literal["owner", "staff"]


def _get_supabase_auth_config() -> tuple[str | None, str | None]:
    env_path = Path(__file__).resolve().parents[1] / ".env"
    load_dotenv(dotenv_path=env_path)
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    anon_key = os.getenv("SUPABASE_ANON_KEY", "").strip()
    return supabase_url or None, anon_key or None


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A valid access token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    supabase_url, anon_key = _get_supabase_auth_config()
    if not supabase_url or not anon_key:
        missing = []
        if not supabase_url:
            missing.append("SUPABASE_URL")
        if not anon_key:
            missing.append("SUPABASE_ANON_KEY")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Supabase authentication is not configured on the backend. "
                f"Set: {', '.join(missing)}."
            ),
        )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(
                f"{supabase_url.rstrip('/')}/auth/v1/user",
                headers={
                    "apikey": anon_key,
                    "Authorization": f"Bearer {credentials.credentials}",
                },
            )
    except httpx.RequestError as error:
        logger.warning(
            "Supabase Auth user verification failed (%s)",
            type(error).__name__,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The authentication service is unavailable.",
        ) from error

    if response.status_code in {
        status.HTTP_400_BAD_REQUEST,
        status.HTTP_401_UNAUTHORIZED,
        status.HTTP_403_FORBIDDEN,
    }:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The access token is invalid or expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if response.status_code != status.HTTP_200_OK:
        logger.error(
            "Supabase Auth returned HTTP %s during token verification",
            response.status_code,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The authentication service could not verify the access token.",
        )

    try:
        user_data = response.json()
    except ValueError as error:
        logger.error("Supabase Auth returned an invalid user response.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The authentication service returned an invalid response.",
        ) from error

    if not isinstance(user_data, dict) or not isinstance(user_data.get("id"), str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The access token does not identify a valid user.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user_data.get("email_confirmed_at") and not user_data.get(
        "confirmed_at"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verify your email address before using the workspace.",
        )

    app_metadata = user_data.get("app_metadata")
    role = (
        app_metadata.get("techcare_role")
        if isinstance(app_metadata, dict)
        else None
    )
    if role not in _WORKSPACE_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A workspace administrator must grant your account access.",
        )

    email = user_data.get("email")
    return AuthenticatedUser(
        id=user_data["id"],
        email=email if isinstance(email, str) else None,
        workspace_role=role,
    )
