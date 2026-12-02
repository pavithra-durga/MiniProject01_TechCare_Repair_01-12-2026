import unittest

from scripts.seed_sample_data import SAMPLE_RECORDS, seed_sample_data


class FakeCustomerDAO:
    def __init__(self) -> None:
        self.customers: list[dict[str, str | None]] = []

    def list_all(self) -> list[dict[str, str | None]]:
        return list(self.customers)


class FakeDeviceDAO:
    def __init__(self) -> None:
        self.devices: list[dict[str, str]] = []

    def get_by_customer_and_name(
        self, customer_id: str, device_name: str
    ) -> dict[str, str] | None:
        return next(
            (
                device
                for device in self.devices
                if device["customer_id"] == customer_id
                and device["device_name"] == device_name
            ),
            None,
        )


class FakeShopService:
    def __init__(self) -> None:
        self.customer_dao = FakeCustomerDAO()
        self.device_dao = FakeDeviceDAO()

    def register_customer(
        self,
        name: str,
        phone: str,
        email: str | None,
        address: str | None,
    ) -> dict[str, str | None]:
        customer = {
            "customer_id": f"customer-{len(self.customer_dao.customers) + 1}",
            "name": name,
            "phone": phone,
            "email": email,
            "address": address,
        }
        self.customer_dao.customers.append(customer)
        return customer

    def register_device(
        self, customer_id: str, device_name: str, issue_description: str
    ) -> dict[str, str]:
        device = {
            "customer_id": customer_id,
            "device_name": device_name,
            "issue_description": issue_description,
        }
        self.device_dao.devices.append(device)
        return device


class SeedSampleDataTests(unittest.TestCase):
    def test_seed_creates_six_records_and_skips_them_on_repeat(self) -> None:
        service = FakeShopService()

        first_run = seed_sample_data(service)
        second_run = seed_sample_data(service)

        self.assertEqual(len(SAMPLE_RECORDS), 6)
        self.assertEqual(first_run["customers_created"], 6)
        self.assertEqual(first_run["devices_created"], 6)
        self.assertEqual(second_run["customers_created"], 0)
        self.assertEqual(second_run["customers_skipped"], 6)
        self.assertEqual(second_run["devices_created"], 0)
        self.assertEqual(second_run["devices_skipped"], 6)
        self.assertEqual(len(service.customer_dao.customers), 6)
        self.assertEqual(len(service.device_dao.devices), 6)
        self.assertTrue(
            all(
                device["issue_description"].startswith(
                    ("Phone:", "Laptop:", "Tablet:")
                )
                for device in service.device_dao.devices
            )
        )


if __name__ == "__main__":
    unittest.main()
