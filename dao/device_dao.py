from typing import Any

from supabase import Client

from config.db import get_supabase_client


class DeviceDAO:
    def __init__(self, client: Client | None = None) -> None:
        self.client = client if client is not None else get_supabase_client()

    def create(
        self,
        customer_id: str,
        device_name: str,
        issue_description: str,
        status: str = "pending",
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("devices")
            .insert(
                {
                    "customer_id": customer_id,
                    "device_name": device_name,
                    "issue_description": issue_description,
                    "status": status,
                }
            )
            .execute()
        )
        return response.data[0] if response.data else None

    def get_by_id(self, device_id: str) -> dict[str, Any] | None:
        response = (
            self.client.table("devices")
            .select("*")
            .eq("device_id", device_id)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_all(self) -> list[dict[str, Any]]:
        return self.client.table("devices").select("*").execute().data

    def list_by_customer(self, customer_id: str) -> list[dict[str, Any]]:
        return (
            self.client.table("devices")
            .select("*")
            .eq("customer_id", customer_id)
            .execute()
            .data
        )

    def get_by_customer_and_name(
        self, customer_id: str, device_name: str
    ) -> dict[str, Any] | None:
        response = (
            self.client.table("devices")
            .select("*")
            .eq("customer_id", customer_id)
            .eq("device_name", device_name)
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def update_status(self, device_id: str, status: str) -> dict[str, Any] | None:
        response = (
            self.client.table("devices")
            .update({"status": status})
            .eq("device_id", device_id)
            .execute()
        )
        return response.data[0] if response.data else None
