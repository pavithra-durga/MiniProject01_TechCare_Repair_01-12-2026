from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, status

from backend.dependencies import (
    CustomerDAODependency,
    DeviceDAODependency,
    RepairOrderDAODependency,
    ShopServiceDependency,
)
from backend.schemas import (
    CustomerCreate,
    CustomerListResponse,
    CustomerResponse,
    DeviceListResponse,
    DeviceRegister,
    DeviceResponse,
    RepairOrderCompletionResponse,
    RepairOrderCreate,
    RepairOrderListResponse,
    RepairOrderResponse,
    RepairOrderStatusUpdate,
)

router = APIRouter(tags=["repairs"])

_NOT_FOUND_ERRORS = (
    "Customer not found:",
    "Device not found:",
    "Repair order not found:",
)


def _service_error(error: ValueError) -> HTTPException:
    message = str(error)
    status_code = (
        status.HTTP_404_NOT_FOUND
        if message.startswith(_NOT_FOUND_ERRORS)
        else status.HTTP_422_UNPROCESSABLE_ENTITY
    )
    return HTTPException(status_code=status_code, detail=message)


@router.get("/customers", response_model=CustomerListResponse)
def list_customers(customer_dao: CustomerDAODependency) -> CustomerListResponse:
    return CustomerListResponse(customers=customer_dao.list_all())


@router.post(
    "/customers",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_customer(
    payload: CustomerCreate,
    shop_service: ShopServiceDependency,
) -> CustomerResponse:
    try:
        return shop_service.register_customer(
            name=payload.name,
            phone=payload.phone,
            email=payload.email,
            address=payload.address,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.get("/devices", response_model=DeviceListResponse)
def list_devices(
    device_dao: DeviceDAODependency,
    customer_id: str | None = Query(
        default=None, min_length=1, pattern=r"^\S(?:.*\S)?$"
    ),
) -> DeviceListResponse:
    devices = (
        device_dao.list_by_customer(customer_id)
        if customer_id is not None
        else device_dao.list_all()
    )
    return DeviceListResponse(devices=devices)


@router.get("/repair-orders", response_model=RepairOrderListResponse)
def list_repair_orders(
    repair_order_dao: RepairOrderDAODependency,
) -> RepairOrderListResponse:
    return RepairOrderListResponse(orders=repair_order_dao.list_all())


@router.post(
    "/devices",
    response_model=DeviceResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_device(
    payload: DeviceRegister,
    shop_service: ShopServiceDependency,
) -> DeviceResponse:
    try:
        return shop_service.register_device(
            customer_id=payload.customer_id,
            device_name=payload.device_name,
            issue_description=payload.issue_description,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.post(
    "/repair-orders",
    response_model=RepairOrderResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_repair_order(
    payload: RepairOrderCreate,
    shop_service: ShopServiceDependency,
) -> RepairOrderResponse:
    try:
        return shop_service.create_repair_order(
            device_id=payload.device_id,
            assigned_technician=payload.assigned_technician,
        )
    except ValueError as error:
        raise _service_error(error) from error


@router.patch("/repair-orders/{order_id}/status", response_model=RepairOrderResponse)
def update_repair_order_status(
    order_id: Annotated[str, Path(min_length=1, pattern=r"^\S(?:.*\S)?$")],
    payload: RepairOrderStatusUpdate,
    shop_service: ShopServiceDependency,
) -> RepairOrderResponse:
    try:
        return shop_service.update_repair_order_status(order_id, payload.status)
    except ValueError as error:
        raise _service_error(error) from error


@router.post(
    "/repair-orders/{order_id}/complete",
    response_model=RepairOrderCompletionResponse,
)
def complete_repair_order(
    order_id: Annotated[
        str, Path(min_length=1, pattern=r"^\S(?:.*\S)?$")
    ],
    shop_service: ShopServiceDependency,
) -> RepairOrderCompletionResponse:
    try:
        return shop_service.complete_repair_order(order_id)
    except ValueError as error:
        raise _service_error(error) from error
