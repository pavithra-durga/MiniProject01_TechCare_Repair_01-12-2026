from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, status

from backend.dependencies import (
    BillingServiceDependency,
    InvoiceDAODependency,
    InventoryDAODependency,
    RepairOrderDAODependency,
    InventoryServiceDependency,
    ShopServiceDependency,
    ReportServiceDependency,
)
from backend.schemas import (
    InventoryCreate,
    InventoryListResponse,
    InventoryResponse,
    InventoryUpdate,
    InventoryUsageReportResponse,
    InvoiceListResponse,
    InvoiceGenerateRequest,
    InvoicePaidResponse,
    InvoiceResponse,
    RepairTrendsReportResponse,
    RevenueReportResponse,
    SparePartUseRequest,
    SparePartUseResponse,
)

router = APIRouter(tags=["operations"])

_NOT_FOUND_ERRORS = (
    "Repair order not found:",
    "Inventory item not found:",
    "Invoice not found:",
)


def _service_error(error: ValueError) -> HTTPException:
    message = str(error)
    if message.startswith(_NOT_FOUND_ERRORS):
        status_code = status.HTTP_404_NOT_FOUND
    elif message.startswith("Insufficient stock"):
        status_code = status.HTTP_409_CONFLICT
    else:
        status_code = status.HTTP_422_UNPROCESSABLE_ENTITY
    return HTTPException(status_code=status_code, detail=message)


@router.get("/inventory", response_model=InventoryListResponse)
def list_inventory(
    inventory_service: InventoryServiceDependency,
) -> InventoryListResponse:
    return InventoryListResponse(items=inventory_service.list_items())


@router.post(
    "/inventory",
    response_model=InventoryResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_inventory_item(
    payload: InventoryCreate,
    inventory_service: InventoryServiceDependency,
) -> InventoryResponse:
    try:
        return inventory_service.add_item(
            product_name=payload.product_name,
            price=payload.price,
            quantity=payload.quantity,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.post(
    "/repair-order-parts",
    response_model=SparePartUseResponse,
)
def record_spare_part_used(
    payload: SparePartUseRequest,
    shop_service: ShopServiceDependency,
) -> SparePartUseResponse:
    try:
        return shop_service.use_spare_part(
            order_id=payload.order_id,
            product_id=payload.product_id,
            quantity_used=payload.quantity_used,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.patch("/inventory/{product_id}", response_model=InventoryResponse)
def adjust_stock(product_id: str, payload: InventoryUpdate, inventory: InventoryDAODependency):
    item = inventory.adjust_stock(product_id, payload.previous_quantity, payload.quantity)
    if item is None:
        raise HTTPException(409, "Stock changed or the item is unavailable. Refresh before adjusting.")
    return item


@router.get("/invoices/{invoice_id}/parts")
def invoice_parts(invoice_id: str, invoices: InvoiceDAODependency, orders: RepairOrderDAODependency):
    invoice = invoices.get_by_id(invoice_id)
    if not invoice:
        raise HTTPException(404, "Invoice not found.")
    return [{"product_id": p["product_id"], "quantity": p["quantity_used"], "unit_price": p["unit_price"]}
            for p in orders.list_parts_for_order(invoice["order_id"])]


@router.get("/invoices", response_model=InvoiceListResponse)
def list_invoices(
    invoice_dao: InvoiceDAODependency,
) -> InvoiceListResponse:
    return InvoiceListResponse(invoices=invoice_dao.list_all())


@router.post(
    "/invoices",
    response_model=InvoiceResponse,
    status_code=status.HTTP_201_CREATED,
)
def generate_invoice(
    payload: InvoiceGenerateRequest,
    billing_service: BillingServiceDependency,
) -> InvoiceResponse:
    try:
        return billing_service.generate_invoice(
            order_id=payload.order_id,
            labor_charge=payload.labor_charge,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.post(
    "/invoices/{invoice_id}/pay",
    response_model=InvoicePaidResponse,
)
def mark_invoice_paid(
    invoice_id: Annotated[
        str, Path(min_length=1, pattern=r"^\S(?:.*\S)?$")
    ],
    billing_service: BillingServiceDependency,
) -> InvoicePaidResponse:
    try:
        return billing_service.pay_invoice(invoice_id)
    except ValueError as error:
        raise _service_error(error) from error


@router.get(
    "/reports/repair-trends",
    response_model=RepairTrendsReportResponse,
)
def repair_trends_report(
    report_service: ReportServiceDependency,
) -> RepairTrendsReportResponse:
    return report_service.repair_trends_report()


@router.get(
    "/reports/inventory-usage",
    response_model=InventoryUsageReportResponse,
)
def inventory_usage_report(
    report_service: ReportServiceDependency,
) -> InventoryUsageReportResponse:
    return report_service.inventory_usage_report()


@router.get(
    "/reports/revenue",
    response_model=RevenueReportResponse,
)
def revenue_report(
    report_service: ReportServiceDependency,
) -> RevenueReportResponse:
    return report_service.revenue_report()
