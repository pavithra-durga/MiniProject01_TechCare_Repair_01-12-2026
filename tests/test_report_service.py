import unittest
from unittest.mock import patch

from httpx import ConnectError

from services.report_service import ReportService


class Query:
    def __init__(self, rows):
        self.rows = rows

    def select(self, _columns):
        return self

    def execute(self):
        return type("Result", (), {"data": self.rows})()


class ReadOnlyClient:
    def __init__(self):
        self.tables = {
            "repair_orders": [{"repair_status": "pending", "assigned_technician": "Asha"}],
            "repair_order_parts": [],
            "inventory": [{"product_id": "part-1", "product_name": "Battery", "quantity": 3}],
            "invoice": [{"amount": 1500, "payment_status": "paid"}],
        }

    def table(self, name):
        if name == "reports":
            raise AssertionError("Report GET must not write a history record")
        return Query(self.tables[name])


class ReportServiceTests(unittest.TestCase):
    def test_reports_only_read_business_data(self):
        service = ReportService(ReadOnlyClient(), None)
        self.assertEqual(service.repair_trends_report()["total_orders"], 1)
        self.assertEqual(service.inventory_usage_report()["low_stock_items"][0]["quantity"], 3)
        self.assertEqual(service.revenue_report()["paid_revenue"], 1500.0)

    def test_transient_report_read_retries_without_writing(self):
        class FlakyClient(ReadOnlyClient):
            def __init__(self):
                super().__init__()
                self.attempts = 0

            def table(self, name):
                query = super().table(name)
                if name == "invoice":
                    original_execute = query.execute

                    def execute():
                        self.attempts += 1
                        if self.attempts < 3:
                            raise ConnectError("Server disconnected")
                        return original_execute()

                    query.execute = execute
                return query

        client = FlakyClient()
        with patch("services.report_service.time.sleep"):
            result = ReportService(client, None).revenue_report()
        self.assertEqual(result["paid_revenue"], 1500.0)
        self.assertEqual(client.attempts, 3)


if __name__ == "__main__":
    unittest.main()
