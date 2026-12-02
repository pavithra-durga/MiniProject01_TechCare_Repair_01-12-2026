from typing import Any

from supabase import Client

from config.db import get_supabase_client


class ReportDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def log_report(
        self,
        report_type: str,
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("reports")
            .insert({"report_type": report_type})
            .execute()
        )
        return response.data[0] if response.data else None

    def list_history(self) -> list[dict[str, Any]]:
        return self.client.table("reports").select("*").execute().data
