-- Fase 1: Auth (Phone + 6-digit PIN), Sessions, Store Profile, Demo Clock, & Activity Logs

CREATE TABLE IF NOT EXISTS pawon_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone TEXT NOT NULL UNIQUE,
    pin_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'owner',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pawon_sessions (
    token TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES pawon_users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pawon_sessions_user_id
    ON pawon_sessions (user_id);

CREATE TABLE IF NOT EXISTS store_profiles (
    id UUID PRIMARY KEY,
    store_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    target_margin_pct DOUBLE PRECISION NOT NULL DEFAULT 35.0,
    demo_time_override TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_type TEXT NOT NULL CHECK (activity_type IN ('kasir', 'hpp', 'stok', 'belanja', 'supplier', 'sistem')),
    action_label TEXT NOT NULL DEFAULT 'Aktivitas',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    amount_idr BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at
    ON activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_type
    ON activity_logs (activity_type);

-- Seed default owner (phone: 081227009988, PIN: 123456) & QA owner (081234567890, PIN: 123456)
INSERT INTO pawon_users (id, phone, pin_hash, full_name, role)
VALUES
    (
        '00000000-0000-0000-0000-000000000001',
        '081227009988',
        encode(sha256('pawon_pin_salt_2026:123456'::bytea), 'hex'),
        'Bu Sari',
        'owner'
    ),
    (
        '00000000-0000-0000-0000-000000000002',
        '081234567890',
        encode(sha256('pawon_pin_salt_2026:123456'::bytea), 'hex'),
        'QA Pawon',
        'owner'
    )
ON CONFLICT (phone) DO NOTHING;

-- Seed default store profile
INSERT INTO store_profiles (id, store_name, owner_name, phone, address, target_margin_pct, demo_time_override)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Bakpia & Dapur Pawon Jogja',
    'Bu Sari',
    '081227009988',
    'Jl. Malioboro No. 42, Yogyakarta',
    35.0,
    NULL
)
ON CONFLICT (id) DO NOTHING;
