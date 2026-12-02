import unittest

from services.billing_service import BillingService


class FakeRepairOrderDAO:
    def __init__(self, status: str) -> None:
        self.order = {"order_id": "order-1", "repair_status": status}
        self.parts = [{"quantity_used": 2, "unit_price": 4500.0}]

    def get_by_id(self, order_id: str) -> dict[str, str] | None:
        return self.order if order_id == self.order["order_id"] else None

    def list_parts_for_order(self, order_id: str) -> list[dict[str, float | int]]:
        return self.parts


class FakeInvoiceDAO:
    def __init__(self) -> None:
        self.invoice: dict[str, str | float] | None = None

    def create(
        self, repair_order_id: str, amount: float, status: str
    ) -> dict[str, str | float]:
        self.invoice = {
            "invoice_id": "invoice-1",
            "order_id": repair_order_id,
            "amount": amount,
            "payment_status": status,
        }
        return self.invoice

    def get_by_id(self, invoice_id: str) -> dict[str, str | float] | None:
        if self.invoice and self.invoice["invoice_id"] == invoice_id:
            return self.invoice
        return None

    def mark_paid(self, invoice_id: str) -> dict[str, str | float] | None:
        if self.invoice is None or self.invoice["invoice_id"] != invoice_id:
            return None
        self.invoice["payment_status"] = "paid"
        return self.invoice


class BillingServiceWorkflowTests(unittest.TestCase):
    def test_invoice_requires_completed_repair_order(self) -> None:
        for status in ("pending", "in_progress", "cancelled"):
            with self.subTest(status=status):
                invoice_dao = FakeInvoiceDAO()
                service = BillingService(
                    invoice_dao=invoice_dao,
                    order_dao=FakeRepairOrderDAO(status),
                )

                with self.assertRaisesRegex(ValueError, "must be completed"):
                    service.generate_invoice("order-1", labor_charge=800)

                self.assertIsNone(invoice_dao.invoice)

    def test_invoice_totals_parts_and_labor_and_can_be_paid(self) -> None:
        invoice_dao = FakeInvoiceDAO()
        service = BillingService(
            invoice_dao=invoice_dao,
            order_dao=FakeRepairOrderDAO("completed"),
        )

        invoice = service.generate_invoice("order-1", labor_charge=800)
        unpaid_status = invoice["payment_status"]
        paid_invoice = service.pay_invoice("invoice-1")

        self.assertEqual(invoice["amount"], 9800.0)
        self.assertEqual(unpaid_status, "unpaid")
        self.assertEqual(paid_invoice["payment_status"], "paid")


if __name__ == "__main__":
    unittest.main()
