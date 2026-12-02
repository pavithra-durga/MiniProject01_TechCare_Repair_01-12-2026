import os
from pathlib import Path

from dotenv import load_dotenv
from supabase import Client, create_client


def get_supabase_client() -> Client:
    env_path = Path(__file__).resolve().parents[1] / ".env"
    load_dotenv(dotenv_path=env_path)

    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_KEY")

    if not supabase_url or not supabase_key:
        missing = [
            name
            for name, value in (
                ("SUPABASE_URL", supabase_url),
                ("SUPABASE_KEY", supabase_key),
            )
            if not value
        ]
        raise RuntimeError(
            f"Missing required environment variable(s): {', '.join(missing)}. "
            "Set them in the project .env file."
        )

    return create_client(supabase_url, supabase_key)
