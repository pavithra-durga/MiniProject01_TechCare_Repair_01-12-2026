from datetime import date
from typing import Any

from supabase import Client

from config.db import get_supabase_client


class RepairOrderDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def create(
        self,
        customer_id: str,
        device_id: str,
        assigned_technician: str,
        status: str = "pending",
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("repair_orders")
            .insert(
                {
                    "customer_id": customer_id,
                    "device_id": device_id,
                    "assigned_technician": assigned_technician,
                    "repair_status": status,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def get_by_id(self, order_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("repair_orders")
            .select("*")
            .eq("order_id", order_id)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_all(self) -> list[dict[str, Any]]:
        return self.client.table("repair_orders").select("*").execute().data

    def update_status(
        self, order_id: str, status: str, end_date: date | None = None
    ) -> dict[str, Any] | None:
        update_data: dict[str, Any] = {"repair_status": status}
        if end_date is not None:
            update_data["end_date"] = end_date.isoformat()

        response = (
            self.client.table("repair_orders")
            .update(update_data)
            .eq("order_id", order_id)
            .execute()
        )
        return response.data[0] if response.data else None

    def transition_status(
        self, order_id: str, previous_status: str, next_status: str
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("repair_orders")
            .update({"repair_status": next_status})
            .eq("order_id", order_id)
            .eq("repair_status", previous_status)
            .execute()
        )
        return response.data[0] if response.data else None

    def add_part_used(
        self,
        order_id: str,
        product_id: str,
        quantity_used: int,
        unit_price: float,
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("repair_order_parts")
            .insert(
                {
                    "order_id": order_id,
                    "product_id": product_id,
                    "quantity_used": quantity_used,
                    "unit_price": unit_price,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def list_parts_for_order(self, order_id: str) -> list[dict[str, Any]]:
        return (
            self.client.table("repair_order_parts")
            .select("*")
            .eq("order_id", order_id)
            .execute()
            .data
        )
