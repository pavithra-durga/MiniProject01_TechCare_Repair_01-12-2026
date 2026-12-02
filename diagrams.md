# TechCare Full-Stack Diagrams

## 1. System architecture

```mermaid
flowchart TD
    Staff["Shop staff"]
    React["React web frontend<br/>Vite"]
    ApiClient["Frontend API client"]
    FastAPI["FastAPI REST API"]
    Routers["Repairs, operations, and AI routers"]
    Schemas["Pydantic request/response schemas"]

    subgraph ServiceLayer["Service layer"]
        ShopService["ShopService"]
        InventoryService["InventoryService"]
        BillingService["BillingService"]
        ReportService["ReportService"]
        AIService["AIService"]
    end

    subgraph DAOLayer["DAO layer"]
        CustomerDAO["CustomerDAO"]
        DeviceDAO["DeviceDAO"]
        RepairOrderDAO["RepairOrderDAO"]
        InventoryDAO["InventoryDAO"]
        InvoiceDAO["InvoiceDAO"]
        ReportDAO["ReportDAO"]
    end

    CLI["Python CLI"]
    SupabaseClient["Supabase client / PostgREST"]
    Postgres[("Supabase PostgreSQL")]
    Gemini["Gemini API<br/>gemini-2.5-flash"]
    Config["Server configuration<br/>root .env"]

    Staff --> React
    Staff --> CLI
    React --> ApiClient
    ApiClient -->|"HTTP + JSON"| FastAPI
    FastAPI --> Routers
    FastAPI --> Schemas
    Routers --> ShopService
    Routers --> InventoryService
    Routers --> BillingService
    Routers --> ReportService
    Routers --> AIService
    CLI --> ShopService
    CLI --> BillingService
    CLI --> ReportService

    ShopService --> CustomerDAO
    ShopService --> DeviceDAO
    ShopService --> RepairOrderDAO
    ShopService --> InventoryDAO
    InventoryService --> InventoryDAO
    BillingService --> InvoiceDAO
    BillingService --> RepairOrderDAO
    ReportService --> ReportDAO
    AIService --> InventoryDAO

    CustomerDAO --> SupabaseClient
    DeviceDAO --> SupabaseClient
    RepairOrderDAO --> SupabaseClient
    InventoryDAO --> SupabaseClient
    InvoiceDAO --> SupabaseClient
    ReportDAO --> SupabaseClient
    ReportService --> SupabaseClient
    SupabaseClient --> Postgres
    AIService --> Gemini
    Config -.-> FastAPI
    Config -.-> AIService
```

## 2. Database ER schema

This ER diagram mirrors the checked-in [`schema.sql`](schema.sql).

```mermaid
erDiagram
    CUSTOMERS {
        uuid id PK
        text full_name
        text email UK
        text phone
        text address
        timestamptz created_at
    }

    DEVICES {
        uuid id PK
        uuid customer_id FK
        text device_name
        text issue_description
        text manufacturer
        text model
        text serial_number UK
        text status
        timestamptz created_at
    }

    REPAIR_ORDERS {
        uuid id PK
        uuid device_id FK
        text assigned_technician
        text description
        text diagnosis
        text status
        timestamptz opened_at
        timestamptz updated_at
        date end_date
    }

    INVENTORY {
        uuid id PK
        text name
        text sku UK
        integer quantity
        numeric price
        timestamptz created_at
    }

    REPAIR_ORDER_PARTS {
        uuid id PK
        uuid repair_order_id FK
        uuid inventory_id FK
        integer quantity
        numeric unit_price
        timestamptz created_at
    }

    INVOICE {
        uuid id PK
        uuid repair_order_id FK "unique"
        numeric amount
        text status
        timestamptz issued_at
        timestamptz paid_at
    }

    REPORTS {
        uuid id PK
        uuid repair_order_id FK
        text report_type
        jsonb parameters
        timestamptz generated_at
    }

    CUSTOMERS ||--o{ DEVICES : owns
    DEVICES ||--o{ REPAIR_ORDERS : serviced_by
    REPAIR_ORDERS ||--o{ REPAIR_ORDER_PARTS : uses
    INVENTORY ||--o{ REPAIR_ORDER_PARTS : supplies
    REPAIR_ORDERS ||--o| INVOICE : billed_by
    REPAIR_ORDERS o|--o{ REPORTS : referenced_by
```

`INVOICE.repair_order_id` is unique, so an order has at most one invoice.
`REPORTS.repair_order_id` is nullable. Quantities, prices, and amounts have
non-negative checks; repair-order parts also have a unique
`(repair_order_id, inventory_id)` pair. The live DAO mappings currently use
different table-column names from this SQL file; reconcile the deployed
Supabase schema and DAO mappings before treating this SQL as the live schema.

## 3. Class and module structure

```mermaid
classDiagram
    class FrontendApp {
        +selectPage(page)
        +showNotice(message, tone)
    }
    class PageComponents {
        CustomersDevicesPage
        RepairOrdersPage
        InventoryPage
        InvoicesPage
        DashboardPage
    }
    class ApiClient {
        +request(path, options)
        +diagnoseDevice(payload)
        +completeRepairOrder(orderId)
        +generateInvoice(invoice)
        +markInvoicePaid(invoiceId)
    }
    class FastAPIApp
    class RepairsRouter
    class OperationsRouter
    class AIRouter
    class RequestResponseSchemas
    class DiagnosisRequest
    class DiagnosisResponse
    class ShopService {
        +register_customer(name, phone, email, address)
        +register_device(customer_id, device_name, issue_description)
        +create_repair_order(device_id, technician)
        +use_spare_part(order_id, product_id, quantity_used)
        +complete_repair_order(order_id)
    }
    class InventoryService {
        +list_items()
        +add_item(product_name, price, quantity)
    }
    class BillingService {
        +generate_invoice(order_id, labor_charge)
        +pay_invoice(invoice_id)
    }
    class ReportService {
        +repair_trends_report()
        +inventory_usage_report()
        +revenue_report()
    }
    class AIService {
        +diagnose(device_model, device_type, issue_description)
    }
    class CustomerDAO
    class DeviceDAO
    class RepairOrderDAO
    class InventoryDAO
    class InvoiceDAO
    class ReportDAO
    class SupabaseConfig
    class SupabaseClient
    class GeminiAPI
    class CLI

    FrontendApp --> PageComponents
    PageComponents --> ApiClient : fetches live data
    ApiClient --> FastAPIApp : HTTP + JSON
    FastAPIApp --> RepairsRouter
    FastAPIApp --> OperationsRouter
    FastAPIApp --> AIRouter
    RepairsRouter --> RequestResponseSchemas : validates/serializes
    OperationsRouter --> RequestResponseSchemas : validates/serializes
    AIRouter --> DiagnosisRequest : validates input
    AIRouter --> DiagnosisResponse : serializes output
    RepairsRouter --> ShopService
    OperationsRouter --> ShopService
    OperationsRouter --> InventoryService
    OperationsRouter --> BillingService
    OperationsRouter --> ReportService
    AIRouter --> AIService

    ShopService --> CustomerDAO
    ShopService --> DeviceDAO
    ShopService --> RepairOrderDAO
    ShopService --> InventoryDAO
    InventoryService --> InventoryDAO
    BillingService --> InvoiceDAO
    BillingService --> RepairOrderDAO
    ReportService --> ReportDAO : report history
    ReportService --> SupabaseClient : report queries
    AIService --> InventoryDAO : reads current spare parts
    AIService --> GeminiAPI : structured JSON generation
    AIService ..> DiagnosisResponse : validates JSON

    CustomerDAO --> SupabaseClient
    DeviceDAO --> SupabaseClient
    RepairOrderDAO --> SupabaseClient
    InventoryDAO --> SupabaseClient
    InvoiceDAO --> SupabaseClient
    ReportDAO --> SupabaseClient
    SupabaseConfig ..> SupabaseClient : creates
    CLI --> ShopService
    CLI --> BillingService
    CLI --> ReportService
```

The CLI also calls the Python services and DAOs; it is an alternate interface
to the same business workflows.

## 4. End-to-end repair and billing sequence

```mermaid
sequenceDiagram
    actor Staff
    participant UI as React UI
    participant Client as API client
    participant API as FastAPI
    participant Repairs as RepairsRouter
    participant Operations as OperationsRouter
    participant AIRouter
    participant Shop as ShopService
    participant AI as AIService
    participant Billing as BillingService
    participant Orders as RepairOrderDAO
    participant Devices as DeviceDAO
    participant Stock as InventoryDAO
    participant Invoices as InvoiceDAO
    participant Gemini as Gemini API
    participant DB as Supabase PostgreSQL

    Staff->>UI: Create repair order for selected device
    UI->>Client: createRepairOrder(device_id, assigned_technician)
    Client->>API: POST /repair-orders
    API->>Repairs: route request
    Repairs->>Shop: create_repair_order(...)
    Shop->>Orders: Create order
    Orders->>DB: Insert order
    DB-->>Orders: Created order
    Orders-->>Shop: Repair order
    Shop->>Devices: Set device in_progress
    Devices->>DB: Update device
    DB-->>Devices: Updated device
    Devices-->>Shop: Device
    Shop-->>Repairs: Repair order
    Repairs-->>API: Repair order
    API-->>Client: 201 repair order
    Client-->>UI: Order created

    Staff->>UI: Select device type and choose AI Diagnose
    UI->>Client: {device_model, device_type, issue_description}
    Client->>API: POST /ai/diagnose
    API->>AIRouter: route request
    AIRouter->>AI: diagnose(device details)
    AI->>Stock: list current inventory
    Stock->>DB: Select inventory items and quantities
    DB-->>Stock: Inventory records
    Stock-->>AI: Spare parts and available stock
    AI->>Gemini: generate_content with JSON response schema
    Gemini-->>AI: Structured diagnosis JSON
    AI->>AI: Validate response and set stock flags
    AI-->>AIRouter: DiagnosisResponse
    AIRouter-->>API: DiagnosisResponse
    API-->>Client: 200 diagnosis
    Client-->>UI: Show cause, steps, parts, and estimates

    Staff->>UI: Record part and quantity
    UI->>Client: {order_id, product_id, quantity_used}
    Client->>API: POST /repair-order-parts
    API->>Operations: route request
    Operations->>Shop: use_spare_part(...)
    Shop->>Orders: Check order
    Orders->>DB: Select repair order
    DB-->>Orders: Repair order
    Orders-->>Shop: Repair order status
    Shop->>Stock: Read available quantity and price
    Stock->>DB: Select inventory item
    alt Insufficient stock
        Shop-->>Operations: Stock error
        Operations-->>API: 409 conflict
        API-->>Client: 409 with available and requested quantities
        Client-->>UI: Show clear error notice
    else Stock available
        Shop->>Stock: Deduct quantity
        Stock->>DB: Update inventory
        DB-->>Stock: Updated inventory
        Stock-->>Shop: Remaining stock
        Shop->>Orders: Record part and unit price
        Orders->>DB: Insert repair_order_parts
        DB-->>Orders: Part usage
        Orders-->>Shop: Part usage
        Shop-->>Operations: remaining_stock, low_stock_alert
        Operations-->>API: remaining_stock, low_stock_alert
        API-->>Client: 200 spare-part result
        Client-->>UI: Update stock and show result
        opt Remaining stock is below 5
            Client-->>UI: Show low-stock alert
        end
    end

    Staff->>UI: Complete repair
    UI->>Client: completeRepairOrder(order_id)
    Client->>API: POST /repair-orders/{order_id}/complete
    API->>Repairs: route request
    Repairs->>Shop: complete_repair_order(order_id)
    Shop->>Orders: Set repair_status=completed and end_date
    Orders->>DB: Update repair order
    Shop->>Devices: Set device status=repaired
    Devices->>DB: Update device
    DB-->>Devices: Updated device
    Devices-->>Shop: Repaired device
    Shop-->>Repairs: Completed order
    Repairs-->>API: Completed order
    API-->>Client: 200 completed order
    Client-->>UI: Refresh devices, orders, and inventory

    Staff->>UI: Generate invoice with labor charge
    UI->>Client: {order_id, labor_charge}
    Client->>API: POST /invoices
    API->>Operations: route request
    Operations->>Billing: generate_invoice(...)
    Billing->>Orders: Verify completed order and list parts
    Orders->>DB: Read order and used parts
    Billing->>Billing: Sum parts total and labor charge
    Billing->>Invoices: Create unpaid invoice
    Invoices->>DB: Insert invoice
    DB-->>Invoices: Invoice record
    Invoices-->>Billing: Invoice
    Billing-->>Operations: Invoice {amount, payment_status=unpaid}
    Operations-->>API: Invoice {amount, payment_status=unpaid}
    API-->>Client: 201 invoice
    Client-->>UI: Refresh orders and invoices

    Staff->>UI: Mark invoice paid
    UI->>Client: markInvoicePaid(invoice_id)
    Client->>API: POST /invoices/{invoice_id}/pay
    API->>Operations: route request
    Operations->>Billing: pay_invoice(invoice_id)
    Billing->>Invoices: Set payment_status=paid
    Invoices->>DB: Update invoice
    DB-->>Invoices: Paid invoice
    Invoices-->>Billing: Paid invoice
    Billing-->>Operations: Invoice {payment_status=paid}
    Operations-->>API: Invoice {payment_status=paid}
    API-->>Client: 200 invoice
    Client-->>UI: Refresh orders and invoices and show success notice
```
