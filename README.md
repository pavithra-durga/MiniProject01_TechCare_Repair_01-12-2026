# TechCare — Repair Operations Management

TechCare is a full-stack repair-shop application with a React web interface, a
FastAPI REST API, and a Python CLI. Service and DAO layers connect the
application to Supabase PostgreSQL. The Gemini-powered AI Repair Advisor
provides repair triage, diagnostic steps, and inventory-aware parts
recommendations.

## Problem Statement

Repair shops often track customer devices, repair progress, parts usage, and
payments across separate notes or spreadsheets. That makes it harder to find
records, monitor stock, calculate repair charges, and review shop activity.
TechCare brings these workflows together in the CLI and browser interface,
backed by Supabase PostgreSQL.

## Tech Stack and Architecture

- **React 19 and Vite** provide the browser application.
- **FastAPI and Pydantic** expose and validate the REST API.
- **Python services** implement repair, inventory, billing, and reporting
  workflows; **DAOs** perform database queries.
- **Supabase PostgreSQL** stores application data through the Supabase client.
- **Gemini AI** powers `POST /ai/diagnose` through `AIService`, returning a
  structured diagnosis and parts advice informed by current inventory.
- **python-dotenv** loads server-side Supabase settings from the root `.env`.
- **Request paths:** `React -> FastAPI router -> Service -> DAO -> Supabase`;
  the CLI calls the same service/DAO layer for terminal workflows. The
  `AIService` also calls the Gemini API.

## Project Structure

```text
techcare/
├── backend/
│   ├── requirements.txt
│   ├── routers/
│   │   ├── ai.py
│   │   ├── operations.py
│   │   └── repairs.py
│   ├── config.py
│   ├── dependencies.py
│   ├── main.py
│   └── schemas.py
├── cli/
│   └── main.py
├── config/
│   └── db.py
├── dao/
│   ├── customer_dao.py
│   ├── device_dao.py
│   ├── inventory_dao.py
│   ├── invoice_dao.py
│   ├── repair_order_dao.py
│   └── report_dao.py
├── services/
│   ├── ai_service.py
│   ├── billing_service.py
│   ├── inventory_service.py
│   ├── report_service.py
│   └── shop_service.py
├── scripts/
│   ├── __init__.py
│   └── seed_sample_data.py
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── tests/
│   ├── test_ai_service.py
│   ├── test_billing_service.py
│   ├── test_shop_service.py
│   ├── test_seed_sample_data.py
│   └── test_spare_part_contract.py
├── .gitignore
├── .env.example
├── requirements.txt
├── schema.sql
└── diagrams.md
```

## Implemented Features

- **Customer & Device Management:** register and list customers, register
  devices for a selected customer, and filter devices by customer.
- **Repair Order Tracking:** create and list orders, assign technicians, record
  work, and complete repairs while updating device status.
- **Spare Parts Inventory with Low-Stock Alerts:** add stock, track quantities
  and prices, deduct used parts, and flag quantities below five.
- **Billing & Invoicing:** calculate totals from parts plus labor, track
  payment status, and mark invoices paid.
- **Revenue/Trend/Usage Reports:** view repair trends, technician workload,
  parts usage, low-stock items, revenue, unpaid balance, and billing totals.
- **AI Repair Triage & Parts Advisor:** call `POST /ai/diagnose` for a likely
  cause, diagnostic steps, inventory-aware part recommendations, labor
  estimate, and turnaround estimate.
- **Validation and errors:** API requests validate required text, email
  addresses, quantities, amounts, and status values. Invalid input returns
  `422`, missing records return `404`, insufficient stock returns `409`, and
  database failures use explicit `500`/`503` responses.

## Database Schema

The supplied [`schema.sql`](schema.sql) defines seven tables:

| Table | Purpose |
| --- | --- |
| `customers` | Customer name and contact details. |
| `devices` | Devices registered to customers, including device information and status. |
| `repair_orders` | Repair work, assigned technician, diagnosis, status, and dates. |
| `inventory` | Parts and products, including SKU, quantity, and price. |
| `repair_order_parts` | Parts used on repair orders, with quantity and unit price. |
| `invoice` | A repair order's billed amount and payment status. |
| `reports` | Generated report type, optional related repair order, and parameters. |

The schema uses UUID primary keys and foreign keys. It also defines delete
behavior, non-negative quantity and amount checks, and status constraints.
Repair orders reference devices; parts reference both repair orders and
inventory; invoices reference repair orders; and reports may optionally
reference a repair order.

### Schema compatibility note

The current DAO mappings target column names from a different Supabase schema
than the checked-in `schema.sql`. For example, the DAOs use names such as
`customers.customer_id` and `name`, `repair_orders.order_id` and
`repair_status`, `inventory.product_id` and `product_name`, and
`invoice.invoice_id` and `payment_status`; `schema.sql` instead defines `id`,
`full_name`, `status`, and `name` for those concepts. Some required DAO fields
also differ between the schemas.

As a result, applying `schema.sql` unchanged does **not** make the current
application schema-compatible. Before using the CLI with a new Supabase
database, reconcile the SQL schema and DAO mappings so their table and column
names match. Review the existing database before applying schema changes.

### Workflow consistency caveat

Some multi-step service operations use separate Supabase requests rather than
a database transaction. Recording a part updates stock before inserting the
usage record; completing an order updates the order before updating its
device; and creating an order also updates the device after inserting the
order. If a later request fails, an earlier change may remain committed.
Concurrent part-use requests can also race between checking and updating
stock. For production use, move these related writes into PostgreSQL
transactions (for example, database functions/RPCs with an atomic stock
check). The current schema/DAO compatibility issue must be resolved first.

## Setup and Startup

### Requirements

- Python 3.10 or newer
- Node.js 20.19+ or 22.12+ with npm (required by the installed Vite version)
- A Supabase project and database

### 1. Create and activate a virtual environment

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux, activate it with:

```bash
source .venv/bin/activate
```

### 2. Install Python dependencies

From the project root, install the shared dependencies and FastAPI backend
dependencies:

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install -r backend/requirements.txt
```

### 3. Configure Supabase

Copy `.env.example` to `.env` if it does not already exist. Set the project API
URL and key in the root `.env`:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Then set the server-side environment variables in `.env`:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=replace-with-your-supabase-api-key
SUPABASE_ANON_KEY=sb_publishable_REPLACE_ME
GEMINI_API_KEY=your_gemini_api_key_here
```

Keep `.env` private and do not commit real credentials. The Supabase key is
server-side configuration; never put it in a `VITE_` variable or frontend file.
The AI diagnosis endpoint also requires a Gemini API key in `GEMINI_API_KEY`.
The checked-in root `.gitignore` ignores `.env` and `.env.*` while allowing the
example templates. Copy `frontend/.env.example` to `frontend/.env.local` if
needed. Set `VITE_SUPABASE_URL` to the same project URL as `SUPABASE_URL` and
use that project's publishable or legacy anon key for both `SUPABASE_ANON_KEY`
and `VITE_SUPABASE_ANON_KEY`.

In Supabase Dashboard → Authentication → Sign In / Providers → Email, enable
the email provider, new user signups, and email confirmation. Under
Authentication → URL Configuration, allow these development redirect URLs:

- `http://127.0.0.1:5179/?auth=login` for signup confirmation and resends.
- `http://127.0.0.1:5179/?auth=update-password` for password recovery.

Registration creates an Auth account. A project administrator grants workspace
access by setting `app_metadata.techcare_role` to `owner` or `staff` for the
approved user. Both roles pass the existing API access check.

### 4. Prepare the database

Review [`schema.sql`](schema.sql) and the schema compatibility note above.
After reconciling the column names with the DAOs, run the SQL in the Supabase
Dashboard's SQL Editor (or through your preferred PostgreSQL client).

### 5. Start the CLI

With the virtual environment active and the database configured:

```bash
python -m cli.main
```

## FastAPI Backend

With `.venv` active and the root `.env` configured, start the API from the
project root so it can import the config, DAO, and service packages:

```bash
uvicorn backend.main:app --reload
```

The app loads the existing `.env` settings and checks `SUPABASE_URL` and
`SUPABASE_KEY` during startup. `GEMINI_API_KEY` is required when using the
AI Repair Advisor. The `/health` endpoint reports application readiness after
the database configuration check. CORS is enabled for `http://localhost:5173` and
`http://localhost:3000`. Validation and Supabase database errors use a
consistent JSON error envelope. Domain request and response models are defined
in [`backend/schemas.py`](backend/schemas.py). The repairs router provides
`GET/POST /customers`, `GET/POST /devices` (optionally filtered with
`customer_id`), `GET /repair-orders`, `POST /repair-orders`, and
`POST /repair-orders/{order_id}/complete`. The operations router provides
`GET/POST /inventory`, `POST /repair-order-parts`, `GET/POST /invoices`,
`POST /invoices/{invoice_id}/pay`, and GET endpoints for repair trends,
inventory usage, and revenue reports. The AI router provides
`POST /ai/diagnose`, accepting `device_model`, `device_type`, and
`issue_description` and returning a structured repair diagnosis based on
current inventory.
Check readiness at `http://localhost:8000/health` and browse the interactive
API documentation at `http://localhost:8000/docs`.

## React Frontend

From the project root, install the frontend packages and start the React/Vite
development server:

```sh
cd frontend
npm install
npm run dev
```

The development app runs at `http://127.0.0.1:5179`. The frontend environment
example points `VITE_API_BASE_URL` to `http://127.0.0.1:8000`. Adjust it in
`frontend/.env.local` when the API uses a different URL.

## Seed Sample Data

With `.venv` active and the root `.env` configured for a development database,
run this from the project root:

```powershell
python -m scripts.seed_sample_data
```

The script uses `ShopService` and its existing DAOs. It finds customers by
phone or email and devices by customer and model name, skipping existing
records on repeat runs. Since the current device model has no separate type
field, the sample device category is prefixed to its issue description. This
script writes to the Supabase project configured in `.env`; review the target
before running it.

## Run and Test the Full Workflow

Configure the project-root `.env` with a **development/test Supabase project**
before starting the API. In two PowerShell terminals opened at the project root,
run:

**Terminal 1 — FastAPI**

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2 — React**

```powershell
Set-Location frontend
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open `http://localhost:5173` and exercise the workflow:

1. In **Customers & devices**, register Ramesh Rao (`9876543210`,
   `ramesh.rao@example.com`, `14 MG Road, Vijayawada`), select that customer,
   then register a `Samsung Galaxy S23` with issue description `Cracked screen
   and touch not responding`.
2. In **Inventory**, add `OLED Display Panel` with quantity `5` and unit price
   `4500`.
3. In **Repair orders**, create an order for the Samsung device assigned to
   `Karthik Nair`.
4. In **AI Repair Advisor**, select `Phone` as the device type if it is not
   suggested automatically, then choose **AI Diagnose**. Review the likely
   cause, diagnostic steps, parts availability, labor estimate, and turnaround.
   The advisor does not change the repair order or inventory.
5. In **Repair orders**, record one OLED panel as used and then complete the
   order. Stock should become `4` and show a low-stock indicator.
6. In **Invoices**, generate an invoice for that order with labor charge `800`.
   The total should be `5300`; use **Mark paid** to update its status.
7. In **Dashboard & reports**, refresh the data. On a clean test database,
   repair trends should show the completed order, parts usage should show one
   OLED panel used, and revenue should show `5300` billed and paid with no
   unpaid balance.

The workflow writes records to Supabase. Use a disposable development database
or unique sample records when repeating the test; applying `schema.sql` also
requires resolving the schema/DAO compatibility note above.

Run the focused Python workflow tests from the project root with:

```powershell
python -m unittest discover -s tests -v
```

Check the React production build with:

```powershell
Set-Location frontend
npm run build
```

## CLI Menu Walkthrough

At the main menu, choose:

1. **Register Customer** — enter a required name and phone; email and address
   are optional.
2. **List Customers** — display saved customer records.
3. **Register Device** — select an existing customer by its numbered list, then
   enter the device name and issue description.
4. **Create Repair Order** — select an existing device and enter the assigned
   technician.
5. **Record Spare Part Used on Order** — select a repair order and inventory
   item, then enter the quantity used. A low-stock alert appears when remaining
   quantity is below five.
6. **Complete Repair Order** — select the repair order to complete.
7. **Add Inventory Item & View Stock** — enter a name, unit price, and starting
   quantity; the CLI then displays inventory.
8. **Generate Invoice & Mark Paid** — select a repair order, enter the labor
   charge, and optionally select an invoice to mark paid.
9. **View Reports** — choose Repair Trends, Parts Usage, or Revenue.

For selections requiring a customer, device, repair order, inventory item, or
invoice ID, the CLI displays existing records and accepts a list number rather
than requiring you to paste a UUID. Enter `0` at the main menu to exit.

## Diagrams

See [`diagrams.md`](diagrams.md) for Mermaid system architecture, database ER,
class/module, and end-to-end repair and billing sequence diagrams.
