import math
from typing import Any

from dao.inventory_dao import InventoryDAO


class InventoryService:
    def __init__(self, inventory_dao: InventoryDAO | None = None) -> None:
        self.inventory_dao = (
            inventory_dao if inventory_dao is not None else InventoryDAO()
        )

    def list_items(self) -> list[dict[str, Any]]:
        return self.inventory_dao.list_all()

    def add_item(
        self, product_name: str, price: float, quantity: int = 0
    ) -> dict[str, Any]:
        if not isinstance(product_name, str) or not product_name.strip():
            raise ValueError("Inventory item name must not be empty.")
        if (
            not isinstance(price, (int, float))
            or isinstance(price, bool)
            or not math.isfinite(price)
            or price < 0
        ):
            raise ValueError("Inventory item price must be a non-negative amount.")
        if (
            not isinstance(quantity, int)
            or isinstance(quantity, bool)
            or quantity < 0
        ):
            raise ValueError("Inventory quantity must be a non-negative integer.")

        item = self.inventory_dao.create(
            name=product_name.strip(),
            price=float(price),
            quantity=quantity,
        )
        if item is None:
            raise RuntimeError("Inventory item creation returned no record.")
        return item
