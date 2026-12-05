-- Fase 3: Shopping Items, Purchases, Orders, Sales (Kasir POS)

CREATE TABLE IF NOT EXISTS shopping_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    qty_amount DOUBLE PRECISION NOT NULL CHECK (qty_amount > 0),
    unit TEXT NOT NULL,
    estimated_cost BIGINT NOT NULL DEFAULT 0 CHECK (estimated_cost >= 0),
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    is_checked BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'receipt_photo', 'voice_note')),
    raw_transcript TEXT NOT NULL DEFAULT '',
    total_spent BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    ingredient_id UUID NOT NULL REFERENCES ingredients(id) ON DELETE RESTRICT,
    qty DOUBLE PRECISION NOT NULL CHECK (qty > 0),
    unit_price BIGINT NOT NULL CHECK (unit_price >= 0),
    previous_unit_price BIGINT NOT NULL DEFAULT 0,
    price_delta_pct DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_name TEXT NOT NULL,
    raw_text TEXT NOT NULL DEFAULT '',
    total_amount BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty DOUBLE PRECISION NOT NULL CHECK (qty > 0),
    subtotal BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note TEXT NOT NULL DEFAULT '',
    total_revenue BIGINT NOT NULL DEFAULT 0,
    total_hpp BIGINT NOT NULL DEFAULT 0,
    total_profit BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sale_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty DOUBLE PRECISION NOT NULL CHECK (qty > 0),
    unit_price BIGINT NOT NULL DEFAULT 0,
    unit_hpp BIGINT NOT NULL DEFAULT 0,
    subtotal_revenue BIGINT NOT NULL DEFAULT 0,
    subtotal_hpp BIGINT NOT NULL DEFAULT 0,
    subtotal_profit BIGINT NOT NULL DEFAULT 0
);

-- Seed initial shopping items for low-stock ingredients
INSERT INTO shopping_items (id, name, qty_amount, unit, estimated_cost, supplier_id, is_checked, notes) VALUES
    ('50000000-0000-0000-0000-000000000001', 'Keju Cheddar', 500, 'gr', 60000, '20000000-0000-0000-0000-000000000003', FALSE, 'Stok menipis untuk Bakpia Keju'),
    ('50000000-0000-0000-0000-000000000002', 'Mentega', 500, 'gr', 42500, '20000000-0000-0000-0000-000000000003', FALSE, 'Belanja pagi')
ON CONFLICT DO NOTHING;

-- Seed 1 initial pending order
INSERT INTO orders (id, customer_name, raw_text, total_amount, status) VALUES
    ('60000000-0000-0000-0000-000000000001', 'Mbak Rina (WA)', 'Pesen Bakpia Keju 2 box diambil siang', 70000, 'pending')
ON CONFLICT DO NOTHING;

INSERT INTO order_items (id, order_id, product_id, qty, subtotal) VALUES
    ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 2, 70000)
ON CONFLICT DO NOTHING;

-- Seed 1 baseline sale
INSERT INTO sales (id, note, total_revenue, total_hpp, total_profit) VALUES
    ('70000000-0000-0000-0000-000000000001', 'Penjualan pagi', 100000, 56000, 44000)
ON CONFLICT DO NOTHING;

INSERT INTO sale_items (id, sale_id, product_id, qty, unit_price, unit_hpp, subtotal_revenue, subtotal_hpp, subtotal_profit) VALUES
    ('71000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 2, 35000, 19100, 70000, 38200, 31800),
    ('71000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 1, 30000, 17800, 30000, 17800, 12200)
ON CONFLICT DO NOTHING;
