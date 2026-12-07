from datetime import date
from typing import Any

from supabase import Client

from config.db import get_supabase_client
from dao.customer_dao import CustomerDAO
from dao.device_dao import DeviceDAO
from dao.inventory_dao import InventoryDAO
from dao.repair_order_dao import RepairOrderDAO


class ShopService:
    def __init__(
        self,
        customer_dao: CustomerDAO | None = None,
        device_dao: DeviceDAO | None = None,
        repair_order_dao: RepairOrderDAO | None = None,
        inventory_dao: InventoryDAO | None = None,
    ) -> None:
        if any(
            dao is None
            for dao in (
                customer_dao,
                device_dao,
                repair_order_dao,
                inventory_dao,
            )
        ):
            client: Client | None = get_supabase_client()
        else:
            client = None

        self.customer_dao = (
            customer_dao if customer_dao is not None else CustomerDAO(client)
        )
        self.device_dao = device_dao if device_dao is not None else DeviceDAO(client)
        self.repair_order_dao = (
            repair_order_dao
            if repair_order_dao is not None
            else RepairOrderDAO(client)
        )
        self.inventory_dao = (
            inventory_dao if inventory_dao is not None else InventoryDAO(client)
        )

    def register_customer(
        self, name: str, phone: str, email: str | None, address: str | None
    ) -> dict[str, Any]:
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Customer name must not be empty.")
        if not isinstance(phone, str) or not phone.strip():
            raise ValueError("Customer phone must not be empty.")

        customer = self.customer_dao.create(
            name=name.strip(),
            phone=phone.strip(),
            email=email,
            address=address,
        )
        if customer is None:
            raise RuntimeError("Customer creation returned no record.")
        return customer

    def register_device(
        self, customer_id: str, device_name: str, issue_description: str
    ) -> dict[str, Any]:
        if not isinstance(device_name, str) or not device_name.strip():
            raise ValueError("Device name must not be empty.")
        if not isinstance(issue_description, str) or not issue_description.strip():
            raise ValueError("Issue description must not be empty.")
        if self.customer_dao.get_by_id(customer_id) is None:
            raise ValueError(f"Customer not found: {customer_id}")

        device = self.device_dao.create(
            customer_id=customer_id,
            device_name=device_name.strip(),
            issue_description=issue_description.strip(),
        )
        if device is None:
            raise RuntimeError("Device creation returned no record.")
        return device

    def create_repair_order(
        self, device_id: str, assigned_technician: str
    ) -> dict[str, Any]:
        if (
            not isinstance(assigned_technician, str)
            or not assigned_technician.strip()
        ):
            raise ValueError("Assigned technician must not be empty.")

        device = self.device_dao.get_by_id(device_id)
        if device is None:
            raise ValueError(f"Device not found: {device_id}")

        order = self.repair_order_dao.create(
            customer_id=device["customer_id"],
            device_id=device_id,
            assigned_technician=assigned_technician.strip(),
            status="in_progress",
        )
        if order is None:
            raise RuntimeError("Repair order creation returned no record.")

        updated_device = self.device_dao.update_status(device_id, "in_progress")
        if updated_device is None:
            raise RuntimeError(f"Could not update status for device: {device_id}")
        return order

    def use_spare_part(
        self, order_id: str, product_id: str, quantity_used: int
    ) -> dict[str, int | bool]:
        if (
            not isinstance(quantity_used, int)
            or isinstance(quantity_used, bool)
            or quantity_used <= 0
        ):
            raise ValueError("Quantity used must be a positive integer.")

        order = self.repair_order_dao.get_by_id(order_id)
        if order is None:
            raise ValueError(f"Repair order not found: {order_id}")
        if order["repair_status"] in ("completed", "cancelled"):
            raise ValueError(
                f"Cannot use spare parts on a {order['repair_status']} repair order."
            )

        inventory_item = self.inventory_dao.get_by_id(product_id)
        if inventory_item is None:
            raise ValueError(f"Inventory item not found: {product_id}")

        available_quantity = inventory_item["quantity"]
        if quantity_used > available_quantity:
            raise ValueError(
                f"Insufficient stock for {inventory_item['product_name']}: "
                f"{available_quantity} available, {quantity_used} requested."
            )

        remaining_stock = available_quantity - quantity_used
        updated_item = self.inventory_dao.update_quantity(
            product_id, remaining_stock
        )
        if updated_item is None:
            raise ValueError(f"Inventory item not found: {product_id}")

        part = self.repair_order_dao.add_part_used(
            order_id=order_id,
            product_id=product_id,
            quantity_used=quantity_used,
            unit_price=float(inventory_item["price"]),
        )
        if part is None:
            raise RuntimeError(
                f"Could not record part usage for repair order: {order_id}"
            )

        return {
            "remaining_stock": remaining_stock,
            "low_stock_alert": remaining_stock < 5,
        }

    def update_repair_order_status(self, order_id: str, next_status: str) -> dict[str, Any]:
        order = self.repair_order_dao.get_by_id(order_id)
        if order is None:
            raise ValueError(f"Repair order not found: {order_id}")
        previous_status = order["repair_status"]
        allowed = {
            "pending": {"in_progress", "cancelled"},
            "in_progress": {"repaired", "cancelled"},
            "repaired": {"in_progress", "cancelled"},
        }
        if next_status == previous_status:
            updated_order = order
        elif next_status in allowed.get(previous_status, set()):
            updated_order = self.repair_order_dao.transition_status(
                order_id, previous_status, next_status
            )
            if updated_order is None:
                raise ValueError("Repair order status changed. Refresh and try again.")
        else:
            raise ValueError(f"Cannot move a {previous_status} repair order to {next_status}.")
        if self.device_dao.update_status(order["device_id"], next_status) is None:
            raise RuntimeError(f"Could not update status for device: {order['device_id']}")
        return updated_order

    def complete_repair_order(self, order_id: str) -> dict[str, Any]:
        order = self.repair_order_dao.get_by_id(order_id)
        if order is None:
            raise ValueError(f"Repair order not found: {order_id}")

        device_id = order["device_id"]
        if order["repair_status"] == "cancelled":
            raise ValueError("Cannot complete a cancelled repair order.")

        if order["repair_status"] == "completed":
            completed_order = order
        else:
            completed_order = self.repair_order_dao.update_status(
                order_id, "completed", end_date=date.today()
            )
            if completed_order is None:
                raise RuntimeError(f"Could not complete repair order: {order_id}")

        updated_device = self.device_dao.update_status(device_id, "repaired")
        if updated_device is None:
            raise RuntimeError(f"Could not update status for device: {device_id}")
        return completed_order
