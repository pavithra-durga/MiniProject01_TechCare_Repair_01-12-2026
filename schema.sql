CREATE TABLE customers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    email text UNIQUE,
    phone text,
    address text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    device_name text NOT NULL,
    issue_description text NOT NULL,
    manufacturer text,
    model text,
    serial_number text UNIQUE,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'repaired', 'completed', 'cancelled')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE repair_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id uuid NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    assigned_technician text NOT NULL,
    description text NOT NULL,
    diagnosis text,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'repaired', 'completed', 'cancelled')),
    opened_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    end_date date
);

CREATE TABLE inventory (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    sku text UNIQUE,
    quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    price numeric(12, 2) NOT NULL CHECK (price >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE repair_order_parts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_order_id uuid NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    inventory_id uuid NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
    quantity integer NOT NULL CHECK (quantity >= 0),
    unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (repair_order_id, inventory_id)
);

CREATE TABLE invoice (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_order_id uuid NOT NULL UNIQUE REFERENCES repair_orders(id) ON DELETE RESTRICT,
    amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
    status text NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('paid', 'unpaid')),
    issued_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz
);

CREATE TABLE reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    repair_order_id uuid REFERENCES repair_orders(id) ON DELETE CASCADE,
    report_type text NOT NULL,
    parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
    generated_at timestamptz NOT NULL DEFAULT now()
);