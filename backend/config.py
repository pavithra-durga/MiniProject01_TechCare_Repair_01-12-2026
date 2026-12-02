from typing import Final

from supabase import Client

from config.db import get_supabase_client

CORS_ORIGINS: Final[tuple[str, ...]] = (
    "http://localhost:5173",
    "http://localhost:3000",
)


def create_supabase_client() -> Client:
    return get_supabase_client()
