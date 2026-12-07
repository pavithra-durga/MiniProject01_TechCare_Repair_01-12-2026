import asyncio
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from backend.auth import get_current_user


class FakeResponse:
    def __init__(self, status_code: int, payload: dict[str, object]) -> None:
        self.status_code = status_code
        self.payload = payload

    def json(self) -> dict[str, object]:
        return self.payload


class FakeAsyncClient:
    def __init__(self, response: FakeResponse) -> None:
        self.response = response
        self.request_url = ""
        self.request_headers: dict[str, str] = {}

    async def __aenter__(self) -> "FakeAsyncClient":
        return self

    async def __aexit__(self, exc_type, exc_value, traceback) -> bool:
        return False

    async def get(self, url: str, headers: dict[str, str]) -> FakeResponse:
        self.request_url = url
        self.request_headers = headers
        return self.response


class AuthTests(unittest.TestCase):
    def test_verified_user_with_admin_assigned_role_is_authenticated(self) -> None:
        client = FakeAsyncClient(
            FakeResponse(
                200,
                {
                    "id": "user-123",
                    "email": "staff@example.com",
                    "email_confirmed_at": "2026-01-01T00:00:00Z",
                    "app_metadata": {"techcare_role": "staff"},
                },
            )
        )
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer", credentials="valid-token"
        )

        with (
            patch(
                "backend.auth._get_supabase_auth_config",
                return_value=("https://project.supabase.co", "anon-key"),
            ),
            patch("backend.auth.httpx.AsyncClient", return_value=client),
        ):
            user = asyncio.run(get_current_user(credentials))

        self.assertEqual(user.id, "user-123")
        self.assertEqual(user.workspace_role, "staff")
        self.assertEqual(client.request_url, "https://project.supabase.co/auth/v1/user")
        self.assertEqual(client.request_headers["Authorization"], "Bearer valid-token")

    def test_unverified_user_is_denied_even_with_workspace_role(self) -> None:
        client = FakeAsyncClient(
            FakeResponse(
                200,
                {
                    "id": "user-123",
                    "email": "staff@example.com",
                    "app_metadata": {"techcare_role": "staff"},
                },
            )
        )
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer", credentials="valid-token"
        )

        with (
            patch(
                "backend.auth._get_supabase_auth_config",
                return_value=("https://project.supabase.co", "anon-key"),
            ),
            patch("backend.auth.httpx.AsyncClient", return_value=client),
            self.assertRaises(HTTPException) as context,
        ):
            asyncio.run(get_current_user(credentials))

        self.assertEqual(context.exception.status_code, 403)
        self.assertIn("Verify your email", context.exception.detail)

    def test_missing_workspace_role_is_denied(self) -> None:
        client = FakeAsyncClient(
            FakeResponse(
                200,
                {
                    "id": "user-123",
                    "email": "staff@example.com",
                    "email_confirmed_at": "2026-01-01T00:00:00Z",
                    "app_metadata": {},
                },
            )
        )
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer", credentials="valid-token"
        )

        with (
            patch(
                "backend.auth._get_supabase_auth_config",
                return_value=("https://project.supabase.co", "anon-key"),
            ),
            patch("backend.auth.httpx.AsyncClient", return_value=client),
            self.assertRaises(HTTPException) as context,
        ):
            asyncio.run(get_current_user(credentials))

        self.assertEqual(context.exception.status_code, 403)
        self.assertIn("administrator", context.exception.detail)


if __name__ == "__main__":
    unittest.main()
