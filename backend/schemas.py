from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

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


class MLIntake(BaseModel):
    """Intake measurements within the synthetic workshop's modeled ranges."""

    model_config = ConfigDict(extra="forbid", strict=True)
    device_age_months: int = Field(ge=1, le=45)
    battery_health: float = Field(ge=0, le=100, allow_inf_nan=False)
    previous_repairs: int = Field(ge=0, le=5)
    technician_experience_years: int = Field(ge=1, le=18)
    device_type: str
    brand: str
    device_model: str
    warranty_status: str
    issue_type: str
    damage_severity: str
    water_damage: bool
    spare_part_required: str
    spare_part_availability: str
    repair_complexity: str


class MLPrediction(BaseModel):
    estimated_repair_cost_inr: float = Field(gt=0, allow_inf_nan=False)
    estimated_repair_duration_hours: float = Field(gt=0, allow_inf_nan=False)
    model_name: str
    disclaimer: str


class MLHealth(BaseModel):
    status: Literal["ready"]


class MLMetadata(BaseModel):
    model_config = ConfigDict(extra="allow")
    input_schema: dict[str, dict[str, str]]
    supported_categories: dict[str, list[str | bool]]
    limitations: list[str]
    models: dict[str, dict]


class MLMetrics(BaseModel):
    synthetic_academic_data: bool
    test_rows: int
    targets: dict[str, dict]
    limitations: list[str]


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


class RepairOrderStatusUpdate(BaseModel):
    status: Literal["in_progress", "repaired", "cancelled"]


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
    previous_quantity: int = Field(ge=0, strict=True)


class InventoryResponse(BaseModel):
    product_id: str
    product_name: str
    quantity: int = Field(ge=0)
    price: float = Field(ge=0, allow_inf_nan=False)


class InventoryListResponse(BaseModel):
    items: list[InventoryResponse]


class DiagnosisTurn(BaseModel):
    symptom: str = Field(min_length=1, max_length=1800)
    assessment: str = Field(max_length=900)


class DiagnosisRequest(BaseModel):
    device_model: NonBlankString = Field(max_length=160)
    device_type: NonBlankString = Field(max_length=50)
    issue_description: NonBlankString = Field(max_length=1800)
    history: list[DiagnosisTurn] = Field(default_factory=list, max_length=3)


class RecommendedPart(BaseModel):
    part_name: str
    in_stock: bool
    reason: str


class DiagnosisResponse(BaseModel):
    likely_cause: str
    diagnostic_steps: list[str]
    recommended_parts: list[RecommendedPart]
    reasoning_summary: str = ""
    inspection_advice: str = ""
    follow_up_question: str = ""
    suggested_fault: str = ""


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
