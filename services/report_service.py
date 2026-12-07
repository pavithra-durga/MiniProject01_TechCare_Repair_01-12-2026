from decimal import Decimal
import logging
import time
from typing import Any

from supabase import Client
from httpx import HTTPError

from dao.report_dao import ReportDAO


logger = logging.getLogger(__name__)


class ReportService:
    def __init__(self, client: Client, report_dao: ReportDAO) -> None:
        self.client = client
        self.report_dao = report_dao

    def _read(self, table: str, columns: str) -> list[dict[str, Any]]:
        for attempt in range(3):
            try:
                return self.client.table(table).select(columns).execute().data
            except (HTTPError, ConnectionError, TimeoutError, OSError) as error:
                if attempt == 2:
                    raise
                logger.warning("Transient Supabase report read failure for %s (%s)", table, type(error).__name__)
                time.sleep(0.25 * (2 ** attempt))

    def repair_trends_report(self) -> dict[str, Any]:
        orders = self._read("repair_orders", "repair_status, assigned_technician")

        status_breakdown: dict[str, int] = {}
        technician_breakdown: dict[str, int] = {}
        for order in orders:
            status = order["repair_status"]
            technician = order["assigned_technician"]
            status_breakdown[status] = status_breakdown.get(status, 0) + 1
            technician_breakdown[technician] = (
                technician_breakdown.get(technician, 0) + 1
            )

        report = {
            "total_orders": len(orders),
            "repair_status_breakdown": status_breakdown,
            "assigned_technician_breakdown": technician_breakdown,
        }
        return report

    def inventory_usage_report(self) -> dict[str, Any]:
        parts = self._read("repair_order_parts", "product_id, quantity_used")
        inventory = self._read("inventory", "product_id, product_name, quantity")

        inventory_by_id = {item["product_id"]: item for item in inventory}
        units_used_by_product: dict[str, int] = {}
        for part in parts:
            product_id = part["product_id"]
            units_used_by_product[product_id] = (
                units_used_by_product.get(product_id, 0) + part["quantity_used"]
            )

        usage_by_product = [
            {
                "product_id": product_id,
                "product_name": inventory_by_id[product_id]["product_name"],
                "quantity_used": quantity_used,
            }
            for product_id, quantity_used in units_used_by_product.items()
        ]
        low_stock_items = [
            {
                "product_id": item["product_id"],
                "product_name": item["product_name"],
                "quantity": item["quantity"],
            }
            for item in inventory
            if item["quantity"] < 5
        ]
        report = {
            "usage_by_product": usage_by_product,
            "low_stock_items": low_stock_items,
        }
        return report

    def revenue_report(self) -> dict[str, Any]:
        invoices = self._read("invoice", "amount, payment_status")

        paid_revenue = Decimal("0")
        unpaid_balance = Decimal("0")
        total_billed = Decimal("0")
        for invoice in invoices:
            amount = Decimal(str(invoice["amount"]))
            total_billed += amount
            if invoice["payment_status"] == "paid":
                paid_revenue += amount
            elif invoice["payment_status"] == "unpaid":
                unpaid_balance += amount

        report = {
            "paid_revenue": float(paid_revenue),
            "unpaid_balance": float(unpaid_balance),
            "total_billed": float(total_billed),
            "invoice_count": len(invoices),
        }
        return report
