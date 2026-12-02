import math
from pprint import pprint
from typing import Any

from config.db import get_supabase_client
from dao.customer_dao import CustomerDAO
from dao.device_dao import DeviceDAO
from dao.inventory_dao import InventoryDAO
from dao.invoice_dao import InvoiceDAO
from dao.repair_order_dao import RepairOrderDAO
from dao.report_dao import ReportDAO
from services.billing_service import BillingService
from services.report_service import ReportService
from services.shop_service import ShopService


def prompt_non_empty(message: str) -> str:
    while True:
        value = input(message).strip()
        if value:
            return value
        print("Value cannot be empty.")


def prompt_int(message: str) -> int:
    while True:
        try:
            return int(input(message).strip())
        except ValueError:
            print("Enter a whole number.")


def prompt_float(message: str) -> float:
    while True:
        try:
            value = float(input(message).strip())
            if not math.isfinite(value):
                raise ValueError
            return value
        except ValueError:
            print("Enter a finite number.")


def select_existing_record(
    records: list[dict[str, Any]],
    id_field: str,
    display_fields: tuple[tuple[str, str], ...],
    record_type: str,
) -> str:
    if not records:
        raise ValueError(f"No {record_type} records are available to select.")

    print(f"\nExisting {record_type}s:")
    for index, record in enumerate(records, start=1):
        details = ", ".join(
            f"{label}: {record.get(field, 'N/A')}"
            for field, label in display_fields
        )
        print(f"{index}. {details} (ID: {record[id_field]})")

    while True:
        selection = prompt_int(f"Select {record_type} number: ")
        if 1 <= selection <= len(records):
            return str(records[selection - 1][id_field])
        print(f"Choose a number from 1 to {len(records)}.")


def run_cli() -> None:
    client = get_supabase_client()

    customer_dao = CustomerDAO(client)
    device_dao = DeviceDAO(client)
    inventory_dao = InventoryDAO(client)
    invoice_dao = InvoiceDAO(client)
    repair_order_dao = RepairOrderDAO(client)
    report_dao = ReportDAO(client)

    shop_service = ShopService(
        customer_dao=customer_dao,
        device_dao=device_dao,
        repair_order_dao=repair_order_dao,
        inventory_dao=inventory_dao,
    )
    billing_service = BillingService(
        invoice_dao=invoice_dao,
        order_dao=repair_order_dao,
    )
    report_service = ReportService(client=client, report_dao=report_dao)

    while True:
        print(
            "\nTechCare Menu\n"
            "1. Register Customer\n"
            "2. List Customers\n"
            "3. Register Device\n"
            "4. Create Repair Order\n"
            "5. Record Spare Part Used on Order\n"
            "6. Complete Repair Order\n"
            "7. Add Inventory Item & View Stock\n"
            "8. Generate Invoice & Mark Paid\n"
            "9. View Reports (Trends, Parts Usage, Revenue)\n"
            "0. Exit"
        )
        choice = input("Select an option: ").strip()
        if choice == "0":
            print("Goodbye.")
            return

        try:
            if choice == "1":
                customer = shop_service.register_customer(
                    name=prompt_non_empty("Name: "),
                    phone=prompt_non_empty("Phone: "),
                    email=input("Email (optional): ").strip() or None,
                    address=input("Address (optional): ").strip() or None,
                )
                pprint(customer)
            elif choice == "2":
                pprint(customer_dao.list_all())
            elif choice == "3":
                device = shop_service.register_device(
                    customer_id=select_existing_record(
                        customer_dao.list_all(),
                        "customer_id",
                        (("name", "Name"), ("phone", "Phone"), ("email", "Email")),
                        "customer",
                    ),
                    device_name=prompt_non_empty("Device name: "),
                    issue_description=prompt_non_empty("Issue description: "),
                )
                pprint(device)
            elif choice == "4":
                order = shop_service.create_repair_order(
                    device_id=select_existing_record(
                        device_dao.list_all(),
                        "device_id",
                        (("device_name", "Device"), ("status", "Status")),
                        "device",
                    ),
                    assigned_technician=prompt_non_empty(
                        "Assigned technician: "
                    ),
                )
                pprint(order)
            elif choice == "5":
                result = shop_service.use_spare_part(
                    order_id=select_existing_record(
                        repair_order_dao.list_all(),
                        "order_id",
                        (
                            ("repair_status", "Status"),
                            ("assigned_technician", "Technician"),
                        ),
                        "repair order",
                    ),
                    product_id=select_existing_record(
                        inventory_dao.list_all(),
                        "product_id",
                        (
                            ("product_name", "Product"),
                            ("quantity", "Stock"),
                            ("price", "Unit price"),
                        ),
                        "inventory item",
                    ),
                    quantity_used=prompt_int("Quantity used: "),
                )
                pprint(result)
                if result["low_stock_alert"]:
                    print(
                        "LOW STOCK ALERT: "
                        f"{result['remaining_stock']} item(s) remaining."
                    )
            elif choice == "6":
                order = shop_service.complete_repair_order(
                    select_existing_record(
                        repair_order_dao.list_all(),
                        "order_id",
                        (
                            ("repair_status", "Status"),
                            ("assigned_technician", "Technician"),
                        ),
                        "repair order",
                    )
                )
                pprint(order)
            elif choice == "7":
                name = prompt_non_empty("Item name: ")
                price = prompt_float("Unit price: ")
                quantity = prompt_int("Starting quantity: ")
                pprint(
                    inventory_dao.create(
                        name=name,
                        price=price,
                        quantity=quantity,
                    )
                )
                print("Current inventory:")
                pprint(inventory_dao.list_all())
            elif choice == "8":
                invoice = billing_service.generate_invoice(
                    order_id=select_existing_record(
                        repair_order_dao.list_all(),
                        "order_id",
                        (
                            ("repair_status", "Status"),
                            ("assigned_technician", "Technician"),
                        ),
                        "repair order",
                    ),
                    labor_charge=prompt_float("Labor charge: "),
                )
                pprint(invoice)
                while True:
                    pay_now = input("Mark this invoice paid now? (y/n): ").strip().lower()
                    if pay_now in {"y", "yes"}:
                        invoice_id = select_existing_record(
                            invoice_dao.list_all(),
                            "invoice_id",
                            (
                                ("order_id", "Repair order"),
                                ("amount", "Amount"),
                                ("payment_status", "Status"),
                            ),
                            "invoice",
                        )
                        pprint(
                            billing_service.pay_invoice(invoice_id)
                        )
                        break
                    if pay_now in {"n", "no"}:
                        break
                    print("Enter y or n.")
            elif choice == "9":
                while True:
                    print(
                        "\nReports\n"
                        "1. Repair Trends\n"
                        "2. Parts Usage\n"
                        "3. Revenue\n"
                        "0. Back to Main Menu"
                    )
                    report_choice = input("Select a report: ").strip()
                    if report_choice == "0":
                        break
                    if report_choice == "1":
                        pprint(report_service.repair_trends_report())
                    elif report_choice == "2":
                        pprint(report_service.inventory_usage_report())
                    elif report_choice == "3":
                        pprint(report_service.revenue_report())
                    else:
                        print("Choose a report from 0 to 3.")
            else:
                print("Choose an option from 0 to 9.")
        except Exception as error:
            print(f"Error: {error}")


if __name__ == "__main__":
    run_cli()
