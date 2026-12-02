from decimal import Decimal, InvalidOperation
from typing import Any

from supabase import Client

from config.db import get_supabase_client
from dao.invoice_dao import InvoiceDAO
from dao.repair_order_dao import RepairOrderDAO


class BillingService:
    def __init__(
        self,
        invoice_dao: InvoiceDAO | None = None,
        order_dao: RepairOrderDAO | None = None,
    ) -> None:
        if invoice_dao is None or order_dao is None:
            client: Client | None = get_supabase_client()
        else:
            client = None

        self.invoice_dao = (
            invoice_dao if invoice_dao is not None else InvoiceDAO(client)
        )
        self.order_dao = (
            order_dao if order_dao is not None else RepairOrderDAO(client)
        )

    def generate_invoice(
        self, order_id: str, labor_charge: float = 0.0
    ) -> dict[str, Any]:
        try:
            labor_amount = Decimal(str(labor_charge))
        except (InvalidOperation, ValueError):
            raise ValueError("Labor charge must be a non-negative amount.") from None

        if not labor_amount.is_finite() or labor_amount < 0:
            raise ValueError("Labor charge must be a non-negative amount.")

        order = self.order_dao.get_by_id(order_id)
        if order is None:
            raise ValueError(f"Repair order not found: {order_id}")
        if order["repair_status"] != "completed":
            raise ValueError(
                "A repair order must be completed before generating an invoice."
            )

        parts = self.order_dao.list_parts_for_order(order_id)
        parts_amount = sum(
            (
                Decimal(str(part["quantity_used"]))
                * Decimal(str(part["unit_price"]))
                for part in parts
            ),
            Decimal("0"),
        )
        total_amount = float(parts_amount + labor_amount)

        invoice = self.invoice_dao.create(
            repair_order_id=order_id,
            amount=total_amount,
            status="unpaid",
        )
        if invoice is None:
            raise RuntimeError("Invoice creation returned no record.")
        return invoice

    def pay_invoice(self, invoice_id: str) -> dict[str, Any]:
        invoice = self.invoice_dao.get_by_id(invoice_id)
        if invoice is None:
            raise ValueError(f"Invoice not found: {invoice_id}")
        if invoice["payment_status"] == "paid":
            return invoice

        paid_invoice = self.invoice_dao.mark_paid(invoice_id)
        if paid_invoice is None:
            raise RuntimeError(f"Could not mark invoice as paid: {invoice_id}")
        return paid_invoice
