from decimal import Decimal
from typing import Any

from supabase import Client

from dao.report_dao import ReportDAO


class ReportService:
    def __init__(self, client: Client, report_dao: ReportDAO) -> None:
        self.client = client
        self.report_dao = report_dao

    def repair_trends_report(self) -> dict[str, Any]:
        orders = (
            self.client.table("repair_orders")
            .select("repair_status, assigned_technician")
            .execute()
            .data
        )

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
        if self.report_dao.log_report("repair_trends") is None:
            raise RuntimeError("Could not log repair trends report.")
        return report

    def inventory_usage_report(self) -> dict[str, Any]:
        parts = (
            self.client.table("repair_order_parts")
            .select("product_id, quantity_used")
            .execute()
            .data
        )
        inventory = (
            self.client.table("inventory")
            .select("product_id, product_name, quantity")
            .execute()
            .data
        )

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
        if self.report_dao.log_report("inventory_usage") is None:
            raise RuntimeError("Could not log inventory usage report.")
        return report

    def revenue_report(self) -> dict[str, Any]:
        invoices = (
            self.client.table("invoice")
            .select("amount, payment_status")
            .execute()
            .data
        )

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
        if self.report_dao.log_report("revenue") is None:
            raise RuntimeError("Could not log revenue report.")
        return report
