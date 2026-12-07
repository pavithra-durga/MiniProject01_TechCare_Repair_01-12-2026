import os
from pathlib import Path
from typing import Final
from urllib.parse import urlsplit

from dotenv import load_dotenv
from supabase import Client

from config.db import get_supabase_client

LOCAL_CORS_ORIGINS: Final[tuple[str, ...]] = (
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5179",
)


def configured_cors_origins() -> tuple[str, ...]:
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    configured = os.getenv("CORS_ORIGINS", "").strip()
    if not configured:
        return LOCAL_CORS_ORIGINS
    origins = tuple(origin.strip().rstrip("/") for origin in configured.split(",") if origin.strip())
    for origin in origins:
        parsed = urlsplit(origin)
        if parsed.scheme not in ("http", "https") or not parsed.netloc or parsed.path or parsed.query or parsed.fragment:
            raise ValueError("CORS_ORIGINS must contain only HTTP(S) origins, separated by commas.")
    return tuple(dict.fromkeys(origins))


CORS_ORIGINS: Final[tuple[str, ...]] = configured_cors_origins()


def create_supabase_client() -> Client:
    return get_supabase_client()
