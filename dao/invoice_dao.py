from typing import Any

from supabase import Client

from config.db import get_supabase_client


class InvoiceDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def create(
        self,
        repair_order_id: str,
        amount: float,
        status: str = "unpaid",
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("invoice")
            .insert(
                {
                    "order_id": repair_order_id,
                    "amount": amount,
                    "payment_status": status,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def get_by_id(self, invoice_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("invoice")
            .select("*")
            .eq("invoice_id", invoice_id)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_all(self) -> list[dict[str, Any]]:
        return self.client.table("invoice").select("*").execute().data

    def mark_paid(self, invoice_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("invoice")
            .update({"payment_status": "paid"})
            .eq("invoice_id", invoice_id)
            .execute()
        )
        return response.data[0] if response.data else None
