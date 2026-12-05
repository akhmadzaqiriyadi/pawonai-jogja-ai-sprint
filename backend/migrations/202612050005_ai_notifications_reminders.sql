-- Fase 4: AI Action Proposals (HITL), Notifications, & Cron Reminders

CREATE TABLE IF NOT EXISTS ai_action_proposals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    intent TEXT NOT NULL CHECK (intent IN ('purchase', 'sale', 'order', 'reminder', 'stock_query', 'unknown')),
    parser_mode TEXT NOT NULL DEFAULT 'fallback',
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    transcript TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    assistant_reply TEXT NOT NULL DEFAULT '',
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    executed_entity_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ai_proposals_status
    ON ai_action_proposals (status, created_at DESC);

CREATE TABLE IF NOT EXISTS pawon_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notif_type TEXT NOT NULL CHECK (notif_type IN ('low_stock', 'low_margin', 'reminder', 'order', 'ai_action', 'system')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pawon_notifications_created_at
    ON pawon_notifications (created_at DESC);

CREATE TABLE IF NOT EXISTS pawon_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    schedule_hhmm TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'harian' CHECK (frequency IN ('harian', 'mingguan', 'sekali')),
    reminder_type TEXT NOT NULL DEFAULT 'belanja' CHECK (reminder_type IN ('belanja', 'evaluasi', 'tutup_warung', 'custom')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_triggered_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed 3 default daily/weekly UMKM Jogja reminders matching Pagi/Sore/Malam flow
INSERT INTO pawon_reminders (id, title, schedule_hhmm, frequency, reminder_type, is_active) VALUES
    ('90000000-0000-0000-0000-000000000001', 'Belanja Pasar Pagi & Cek Stok Menipis', '05:30', 'harian', 'belanja', TRUE),
    ('90000000-0000-0000-0000-000000000002', 'Evaluasi Margin & Pesanan Sore', '18:00', 'mingguan', 'evaluasi', TRUE),
    ('90000000-0000-0000-0000-000000000003', 'Tutup Warung & Rekap Profit Harian', '20:30', 'harian', 'tutup_warung', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Seed initial notifications matching real Bakpia Jogja low-stock & margin alerts
INSERT INTO pawon_notifications (id, notif_type, title, message, is_read) VALUES
    ('91000000-0000-0000-0000-000000000001', 'low_stock', 'Stok Menipis: Keju Cheddar & Dus Bakpia', 'Keju Cheddar sisa 280 gr (min 400 gr) dan Dus Bakpia sisa 18 pcs (min 50 pcs).', FALSE),
    ('91000000-0000-0000-0000-000000000002', 'low_margin', 'Margin Bakpia Pathok Keju di Bawah Target', 'Margin saat ini 31.2% (target 35.0%) karena harga keju naik +10%.', FALSE)
ON CONFLICT (id) DO NOTHING;
