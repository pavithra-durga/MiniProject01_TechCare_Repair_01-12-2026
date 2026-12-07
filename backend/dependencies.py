from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from supabase import Client

from dao.customer_dao import CustomerDAO
from dao.device_dao import DeviceDAO
from dao.invoice_dao import InvoiceDAO
from dao.inventory_dao import InventoryDAO
from dao.report_dao import ReportDAO
from dao.repair_order_dao import RepairOrderDAO
from services.ai_service import AIConfigurationError, AIService
from services.billing_service import BillingService
from services.inventory_service import InventoryService
from services.ml_service import MLPredictionService
from services.report_service import ReportService
from services.shop_service import ShopService


def get_ml_service(request: Request) -> MLPredictionService:
    service = request.app.state.ml_service
    service.require_ready()
    return service


MLServiceDependency = Annotated[MLPredictionService, Depends(get_ml_service)]


def get_supabase_client(request: Request) -> Client:
    return request.app.state.supabase


SupabaseClientDependency = Annotated[
    Client, Depends(get_supabase_client)
]


def get_customer_dao(
    client: SupabaseClientDependency,
) -> CustomerDAO:
    return CustomerDAO(client)


def get_device_dao(
    client: SupabaseClientDependency,
) -> DeviceDAO:
    return DeviceDAO(client)


def get_repair_order_dao(
    client: SupabaseClientDependency,
) -> RepairOrderDAO:
    return RepairOrderDAO(client)


def get_inventory_dao(
    client: SupabaseClientDependency,
) -> InventoryDAO:
    return InventoryDAO(client)


def get_invoice_dao(
    client: SupabaseClientDependency,
) -> InvoiceDAO:
    return InvoiceDAO(client)


def get_report_dao(
    client: SupabaseClientDependency,
) -> ReportDAO:
    return ReportDAO(client)


CustomerDAODependency = Annotated[CustomerDAO, Depends(get_customer_dao)]
DeviceDAODependency = Annotated[DeviceDAO, Depends(get_device_dao)]
RepairOrderDAODependency = Annotated[
    RepairOrderDAO, Depends(get_repair_order_dao)
]
InventoryDAODependency = Annotated[
    InventoryDAO, Depends(get_inventory_dao)
]
InvoiceDAODependency = Annotated[InvoiceDAO, Depends(get_invoice_dao)]
ReportDAODependency = Annotated[ReportDAO, Depends(get_report_dao)]
ReportClientDependency = SupabaseClientDependency


def get_shop_service(
    customer_dao: CustomerDAODependency,
    device_dao: DeviceDAODependency,
    repair_order_dao: RepairOrderDAODependency,
    inventory_dao: InventoryDAODependency,
) -> ShopService:
    return ShopService(
        customer_dao=customer_dao,
        device_dao=device_dao,
        repair_order_dao=repair_order_dao,
        inventory_dao=inventory_dao,
    )


ShopServiceDependency = Annotated[ShopService, Depends(get_shop_service)]


def get_inventory_service(
    inventory_dao: InventoryDAODependency,
) -> InventoryService:
    return InventoryService(inventory_dao=inventory_dao)


def get_ai_service(
    inventory_dao: InventoryDAODependency,
) -> AIService:
    try:
        return AIService(inventory_dao=inventory_dao)
    except AIConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from error


AIServiceDependency = Annotated[AIService, Depends(get_ai_service)]


InventoryServiceDependency = Annotated[
    InventoryService, Depends(get_inventory_service)
]


def get_billing_service(
    invoice_dao: InvoiceDAODependency,
    order_dao: RepairOrderDAODependency,
) -> BillingService:
    return BillingService(invoice_dao=invoice_dao, order_dao=order_dao)


BillingServiceDependency = Annotated[
    BillingService, Depends(get_billing_service)
]


def get_report_service(
    client: ReportClientDependency,
    report_dao: ReportDAODependency,
) -> ReportService:
    return ReportService(client=client, report_dao=report_dao)


ReportServiceDependency = Annotated[
    ReportService, Depends(get_report_service)
]
