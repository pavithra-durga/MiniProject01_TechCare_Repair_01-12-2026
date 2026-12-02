from typing import Any

from supabase import Client

from config.db import get_supabase_client


class CustomerDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def create(
        self,
        name: str,
        email: str | None = None,
        phone: str | None = None,
        address: str | None = None,
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("customers")
            .insert(
                {
                    "name": name,
                    "email": email,
                    "phone": phone,
                    "address": address,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def get_by_id(self, customer_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("customers")
            .select("*")
            .eq("customer_id", customer_id)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_all(self) -> list[dict[str, Any]]:
        return self.client.table("customers").select("*").execute().data
