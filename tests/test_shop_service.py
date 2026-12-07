import unittest
from datetime import date

from services.shop_service import ShopService


class FakeCustomerDAO:
    pass


class FakeDeviceDAO:
    def __init__(self) -> None:
        self.status = "in_progress"
        self.updated_statuses: list[str] = []

    def update_status(self, device_id: str, status: str) -> dict[str, str]:
        self.status = status
        self.updated_statuses.append(status)
        return {"device_id": device_id, "status": status}


class FakeRepairOrderDAO:
    def __init__(self, status: str) -> None:
        self.order = {
            "order_id": "order-1",
            "device_id": "device-1",
            "repair_status": status,
            "end_date": None,
        }
        self.updated_statuses: list[str] = []
        self.parts: list[dict[str, object]] = []

    def get_by_id(self, order_id: str) -> dict[str, object] | None:
        return self.order if order_id == self.order["order_id"] else None

    def update_status(
        self, order_id: str, status: str, end_date: date | None = None
    ) -> dict[str, object] | None:
        if order_id != self.order["order_id"]:
            return None
        self.order["repair_status"] = status
        self.order["end_date"] = end_date
        self.updated_statuses.append(status)
        return self.order

    def transition_status(
        self, order_id: str, previous_status: str, next_status: str
    ) -> dict[str, object] | None:
        if order_id != self.order["order_id"] or self.order["repair_status"] != previous_status:
            return None
        self.order["repair_status"] = next_status
        self.updated_statuses.append(next_status)
        return self.order

    def add_part_used(
        self,
        order_id: str,
        product_id: str,
        quantity_used: int,
        unit_price: float,
    ) -> dict[str, object]:
        part = {
            "order_id": order_id,
            "product_id": product_id,
            "quantity_used": quantity_used,
            "unit_price": unit_price,
        }
        self.parts.append(part)
        return part


class FakeInventoryDAO:
    def __init__(self, quantity: int = 6) -> None:
        self.item = {
            "product_id": "part-1",
            "product_name": "OLED display panel",
            "quantity": quantity,
            "price": 12.5,
        }
        self.updated_quantities: list[int] = []

    def get_by_id(self, product_id: str) -> dict[str, object] | None:
        return self.item if product_id == self.item["product_id"] else None

    def update_quantity(
        self, product_id: str, quantity: int
    ) -> dict[str, object] | None:
        if product_id != self.item["product_id"]:
            return None
        self.item["quantity"] = quantity
        self.updated_quantities.append(quantity)
        return self.item


def make_service(
    order_status: str, stock: int = 6
) -> tuple[ShopService, FakeRepairOrderDAO, FakeDeviceDAO, FakeInventoryDAO]:
    order_dao = FakeRepairOrderDAO(order_status)
    device_dao = FakeDeviceDAO()
    inventory_dao = FakeInventoryDAO(stock)
    service = ShopService(
        customer_dao=FakeCustomerDAO(),
        device_dao=device_dao,
        repair_order_dao=order_dao,
        inventory_dao=inventory_dao,
    )
    return service, order_dao, device_dao, inventory_dao


class ShopServiceWorkflowTests(unittest.TestCase):
    def test_repair_progress_updates_order_and_device(self) -> None:
        service, order_dao, device_dao, _ = make_service("in_progress")
        updated = service.update_repair_order_status("order-1", "repaired")
        self.assertEqual(updated["repair_status"], "repaired")
        self.assertEqual(order_dao.updated_statuses, ["repaired"])
        self.assertEqual(device_dao.updated_statuses, ["repaired"])
        with self.assertRaisesRegex(ValueError, "Cannot move"):
            service.update_repair_order_status("order-1", "pending")

    def test_part_usage_rejects_completed_and_cancelled_orders(self) -> None:
        for status in ("completed", "cancelled"):
            with self.subTest(status=status):
                service, order_dao, _, inventory_dao = make_service(status)

                with self.assertRaisesRegex(ValueError, status):
                    service.use_spare_part("order-1", "part-1", 1)

                self.assertEqual(inventory_dao.updated_quantities, [])
                self.assertEqual(order_dao.parts, [])

    def test_part_usage_flags_only_stock_below_five(self) -> None:
        for quantity_used, remaining, low_stock in (
            (1, 5, False),
            (2, 4, True),
        ):
            with self.subTest(remaining=remaining):
                service, _, _, inventory_dao = make_service("in_progress")

                result = service.use_spare_part(
                    "order-1", "part-1", quantity_used
                )

                self.assertEqual(result["remaining_stock"], remaining)
                self.assertEqual(result["low_stock_alert"], low_stock)
                self.assertEqual(inventory_dao.item["quantity"], remaining)

    def test_insufficient_stock_reports_part_and_requested_quantity(self) -> None:
        service, order_dao, _, inventory_dao = make_service(
            "in_progress", stock=1
        )

        with self.assertRaisesRegex(
            ValueError,
            "Insufficient stock for OLED display panel: 1 available, 2 requested.",
        ):
            service.use_spare_part("order-1", "part-1", 2)

        self.assertEqual(inventory_dao.updated_quantities, [])
        self.assertEqual(order_dao.parts, [])

    def test_completion_rejects_cancelled_order(self) -> None:
        service, order_dao, device_dao, _ = make_service("cancelled")

        with self.assertRaisesRegex(ValueError, "cancelled"):
            service.complete_repair_order("order-1")

        self.assertEqual(order_dao.updated_statuses, [])
        self.assertEqual(device_dao.updated_statuses, [])

    def test_completion_retry_repairs_device_without_rewriting_order(self) -> None:
        service, order_dao, device_dao, _ = make_service("completed")
        previous_end_date = date(2026, 12, 1)
        order_dao.order["end_date"] = previous_end_date

        result = service.complete_repair_order("order-1")

        self.assertEqual(result["repair_status"], "completed")
        self.assertEqual(result["end_date"], previous_end_date)
        self.assertEqual(order_dao.updated_statuses, [])
        self.assertEqual(device_dao.status, "repaired")
        self.assertEqual(device_dao.updated_statuses, ["repaired"])

    def test_completion_updates_order_and_device(self) -> None:
        service, order_dao, device_dao, _ = make_service("in_progress")

        result = service.complete_repair_order("order-1")

        self.assertEqual(result["repair_status"], "completed")
        self.assertEqual(result["end_date"], date.today())
        self.assertEqual(order_dao.updated_statuses, ["completed"])
        self.assertEqual(device_dao.status, "repaired")
        self.assertEqual(device_dao.updated_statuses, ["repaired"])


if __name__ == "__main__":
    unittest.main()
