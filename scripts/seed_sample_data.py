"""Seed sample customers and devices into the configured Supabase project."""

from dataclasses import dataclass
from typing import Any

from services.shop_service import ShopService


@dataclass(frozen=True)
class SampleCustomerDevice:
    name: str
    phone: str
    email: str
    device_name: str
    device_type: str
    issue_description: str


# The current device model has no device_type field, so retain the category
# in the issue description while keeping the model name unchanged.
SAMPLE_RECORDS = (
    SampleCustomerDevice(
        name="Ananya Sharma",
        phone="9848011201",
        email="ananya.sharma@example.com",
        device_name="iPhone 15",
        device_type="Phone",
        issue_description="cracked rear glass and battery drain",
    ),
    SampleCustomerDevice(
        name="Rohan Verma",
        phone="9848011202",
        email="rohan.verma@example.com",
        device_name="HP Pavilion 15",
        device_type="Laptop",
        issue_description="loose hinge and noisy fan",
    ),
    SampleCustomerDevice(
        name="Meera Nair",
        phone="9848011203",
        email="meera.nair@example.com",
        device_name="Samsung Galaxy Tab S9",
        device_type="Tablet",
        issue_description="intermittent charging port",
    ),
    SampleCustomerDevice(
        name="Vikram Rao",
        phone="9848011204",
        email="vikram.rao@example.com",
        device_name="Dell XPS 13",
        device_type="Laptop",
        issue_description="screen flickering",
    ),
    SampleCustomerDevice(
        name="Priya Reddy",
        phone="9848011205",
        email="priya.reddy@example.com",
        device_name="OnePlus 12R",
        device_type="Phone",
        issue_description="battery swelling",
    ),
    SampleCustomerDevice(
        name="Arjun Menon",
        phone="9848011206",
        email="arjun.menon@example.com",
        device_name="Lenovo IdeaPad Slim 5",
        device_type="Laptop",
        issue_description="unresponsive keyboard keys",
    ),
)


def _normalize_phone(phone: str | None) -> str:
    return "".join(character for character in (phone or "") if character.isdigit())


def _find_existing_customer(
    customers: list[dict[str, Any]], sample: SampleCustomerDevice
) -> dict[str, Any] | None:
    phone = _normalize_phone(sample.phone)
    email = sample.email.casefold()
    matches = [
        customer
        for customer in customers
        if _normalize_phone(customer.get("phone")) == phone
        or str(customer.get("email") or "").strip().casefold() == email
    ]
    if len(matches) > 1:
        raise RuntimeError(
            "Multiple existing customers match a sample phone or email; "
            "resolve the duplicates before seeding."
        )
    return matches[0] if matches else None


def seed_sample_data(shop_service: ShopService) -> dict[str, int]:
    """Create missing sample records and return created/skipped counts."""
    counts = {
        "customers_created": 0,
        "customers_skipped": 0,
        "devices_created": 0,
        "devices_skipped": 0,
    }
    customers = shop_service.customer_dao.list_all()

    for sample in SAMPLE_RECORDS:
        customer = _find_existing_customer(customers, sample)
        if customer is None:
            customer = shop_service.register_customer(
                name=sample.name,
                phone=sample.phone,
                email=sample.email,
                address=None,
            )
            customers.append(customer)
            counts["customers_created"] += 1
            print(f"Created customer: {sample.name}")
        else:
            counts["customers_skipped"] += 1
            print(f"Skipped existing customer: {sample.name}")

        customer_id = customer.get("customer_id")
        if not customer_id:
            raise RuntimeError(
                f"Customer record for {sample.name} has no customer_id."
            )

        existing_device = shop_service.device_dao.get_by_customer_and_name(
            customer_id, sample.device_name
        )
        if existing_device is not None:
            counts["devices_skipped"] += 1
            print(f"Skipped existing device: {sample.device_name} ({sample.name})")
            continue

        shop_service.register_device(
            customer_id=customer_id,
            device_name=sample.device_name,
            issue_description=(
                f"{sample.device_type}: {sample.issue_description}"
            ),
        )
        counts["devices_created"] += 1
        print(f"Created device: {sample.device_name} ({sample.name})")

    return counts


def main() -> None:
    counts = seed_sample_data(ShopService())
    print(
        "Seed complete: "
        f"{counts['customers_created']} customers created, "
        f"{counts['customers_skipped']} customers skipped, "
        f"{counts['devices_created']} devices created, "
        f"{counts['devices_skipped']} devices skipped."
    )


if __name__ == "__main__":
    main()
