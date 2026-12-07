from typing import Any

from supabase import Client

from config.db import get_supabase_client


class InventoryDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def create(
        self,
        name: str,
        price: float,
        quantity: int = 0,
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("inventory")
            .insert(
                {
                    "product_name": name,
                    "price": price,
                    "quantity": quantity,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def get_by_id(self, inventory_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("inventory")
            .select("*")
            .eq("product_id", inventory_id)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def update_quantity(
        self, inventory_id: str, quantity: int
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("inventory")
            .update({"quantity": quantity})
            .eq("product_id", inventory_id)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_all(self) -> list[dict[str, Any]]:
        return self.client.table("inventory").select("*").execute().data

    def adjust_stock(self, product_id: str, previous: int, quantity: int) -> dict[str, Any] | None:
        response = (self.client.table("inventory").update({"quantity": quantity})
                    .eq("product_id", product_id).eq("quantity", previous).execute())
        return response.data[0] if response.data else None
