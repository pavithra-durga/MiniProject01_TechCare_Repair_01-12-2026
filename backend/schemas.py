from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field, StringConstraints

NonBlankString = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1)
]

DeviceStatus = Literal[
    "pending",
    "in_progress",
    "repaired",
    "completed",
    "cancelled",
]
RepairStatus = DeviceStatus
PaymentStatus = Literal["paid", "unpaid"]


class CustomerCreate(BaseModel):
    name: NonBlankString
    phone: NonBlankString
    email: EmailStr | None = None
    address: str | None = None


class CustomerResponse(BaseModel):
    customer_id: str
    name: str
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    created_at: datetime | None = None


class CustomerListResponse(BaseModel):
    customers: list[CustomerResponse]


class DeviceRegister(BaseModel):
    customer_id: NonBlankString
    device_name: NonBlankString
    issue_description: NonBlankString


class DeviceUpdate(BaseModel):
    status: DeviceStatus


class DeviceResponse(BaseModel):
    device_id: str
    customer_id: str
    device_name: str
    issue_description: str
    status: DeviceStatus
    created_at: datetime | None = None


class DeviceListResponse(BaseModel):
    devices: list[DeviceResponse]


class RepairOrderCreate(BaseModel):
    device_id: NonBlankString
    assigned_technician: NonBlankString


class CompleteRepairOrderRequest(BaseModel):
    order_id: NonBlankString


class RepairOrderResponse(BaseModel):
    order_id: str
    customer_id: str
    device_id: str
    assigned_technician: str
    repair_status: RepairStatus
    start_date: date | None = None
    end_date: date | None = None


class RepairOrderListResponse(BaseModel):
    orders: list[RepairOrderResponse]


class RepairOrderCompletionResponse(BaseModel):
    order_id: str
    repair_status: Literal["completed"]
    end_date: date


class SparePartUseRequest(BaseModel):
    order_id: NonBlankString
    product_id: NonBlankString
    quantity_used: int = Field(gt=0, strict=True)


class SparePartUseResponse(BaseModel):
    remaining_stock: int = Field(ge=0)
    low_stock_alert: bool


class InventoryCreate(BaseModel):
    product_name: NonBlankString
    price: float = Field(ge=0, allow_inf_nan=False)
    quantity: int = Field(default=0, ge=0, strict=True)


class InventoryUpdate(BaseModel):
    quantity: int = Field(ge=0, strict=True)


class InventoryResponse(BaseModel):
    product_id: str
    product_name: str
    quantity: int = Field(ge=0)
    price: float = Field(ge=0, allow_inf_nan=False)


class InventoryListResponse(BaseModel):
    items: list[InventoryResponse]


class DiagnosisRequest(BaseModel):
    device_model: NonBlankString
    device_type: NonBlankString
    issue_description: NonBlankString


class RecommendedPart(BaseModel):
    part_name: str
    in_stock: bool
    reason: str


class DiagnosisResponse(BaseModel):
    likely_cause: str
    diagnostic_steps: list[str]
    recommended_parts: list[RecommendedPart]
    estimated_labor_charge: float = Field(ge=0, allow_inf_nan=False)
    estimated_turnaround_hours: float = Field(ge=0, allow_inf_nan=False)


class InvoiceGenerateRequest(BaseModel):
    order_id: NonBlankString
    labor_charge: float = Field(default=0.0, ge=0, allow_inf_nan=False)


class MarkInvoicePaidRequest(BaseModel):
    invoice_id: NonBlankString


class InvoiceResponse(BaseModel):
    invoice_id: str
    order_id: str
    amount: float = Field(ge=0, allow_inf_nan=False)
    payment_status: PaymentStatus
    issued_at: datetime | None = None


class InvoiceListResponse(BaseModel):
    invoices: list[InvoiceResponse]


class InvoicePaidResponse(InvoiceResponse):
    payment_status: Literal["paid"]


class RepairTrendsReportResponse(BaseModel):
    total_orders: int = Field(ge=0)
    repair_status_breakdown: dict[RepairStatus, int]
    assigned_technician_breakdown: dict[str, int]


class InventoryUsageItem(BaseModel):
    product_id: str
    product_name: str
    quantity_used: int = Field(ge=0)


class LowStockItem(BaseModel):
    product_id: str
    product_name: str
    quantity: int = Field(ge=0)


class InventoryUsageReportResponse(BaseModel):
    usage_by_product: list[InventoryUsageItem]
    low_stock_items: list[LowStockItem]


class RevenueReportResponse(BaseModel):
    paid_revenue: float = Field(ge=0, allow_inf_nan=False)
    unpaid_balance: float = Field(ge=0, allow_inf_nan=False)
    total_billed: float = Field(ge=0, allow_inf_nan=False)
    invoice_count: int = Field(ge=0)
