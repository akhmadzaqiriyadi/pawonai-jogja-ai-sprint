-- RAG Knowledge Base (Culinary HPP, Food Cost Ratio, Menu Engineering, Bakpia Jogja Standards)
CREATE TABLE IF NOT EXISTS knowledge_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    keywords TEXT[] NOT NULL DEFAULT '{}',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO knowledge_chunks (id, slug, title, category, source_ref, keywords, content) VALUES
    (
        '80000000-0000-0000-0000-000000000001',
        'food-cost-ratio-umkm',
        'Standar Food Cost Ratio F&B & UMKM Kuliner',
        'food_cost',
        'Standar Manajemen Biaya Kuliner F&B Indonesia',
        ARRAY['food cost', 'ratio', 'hpp', 'margin', 'ideal', 'batas aman', 'umkm', 'komisi', 'persen'],
        'Standar Food Cost Ratio ideal bisnis F&B berada di kisaran 28% hingga 35% dari harga jual. Untuk UMKM kuliner (termasuk bakpia dan oleh-oleh), batas aman maksimal adalah 40%–45% agar masih menyisakan ruang untuk biaya gas/listrik, kemasan box, tenaga kerja, serta komisi aplikasi pesan-antar (20%–30%). Jika Food Cost Ratio melewati 45%, pemilik wajib mengaudit harga supplier atau menaikkan harga jual.'
    ),
    (
        '80000000-0000-0000-0000-000000000002',
        'rumus-hpp-markup-pricing',
        'Rumus HPP BOM & Markup Harga Jual',
        'hpp_pricing',
        'Pedoman Akuntansi Biaya Produksi UMKM Kuliner',
        ARRAY['hpp', 'harga jual', 'markup', 'bom', 'resep', 'kemasan', 'yield loss', 'hitung', 'modal'],
        'Rumus HPP per unit: HPP = SUM(qty_per_unit * harga_satuan_terkecil) + biaya_kemasan + toleransi_yield_loss. Untuk menentukan harga jual berdasarkan target Food Cost Ratio, gunakan rumus Markup Pricing: Harga Jual = HPP / Target_Food_Cost_Pct. Contoh: jika HPP Bakpia Rp19.100 dan target Food Cost 55% (margin 45%), harga jual minimal adalah Rp19.100 / 0.55 = Rp34.727 (dibulatkan Rp35.000).'
    ),
    (
        '80000000-0000-0000-0000-000000000003',
        'menu-engineering-matrix',
        'Menu Engineering Matrix (Kasavana & Smith)',
        'menu_engineering',
        'Kasavana & Smith Menu Engineering Model',
        ARRAY['menu engineering', 'star', 'plowhorse', 'puzzle', 'dog', 'matriks', 'margin', 'laris', 'kontribusi', 'strategi'],
        'Menu Engineering Matrix memetakan produk ke 4 kuadran berdasarkan Popularitas (qty terjual) vs Contribution Margin (Harga Jual - HPP): (1) STAR (Laris + Margin Tinggi): pertahankan kualitas & porsi, tampilkan di etalase utama. (2) PLOWHORSE (Laris + Margin Tipis): evaluasi supplier bahan, kontrol porsi, atau naikkan harga tipis Rp1.000–Rp2.000. (3) PUZZLE (Sepi + Margin Tinggi): dorong promosi & bundling dengan menu Star di Kasir POS. (4) DOG (Sepi + Margin Tipis): perbarui resep atau kurangi stok.'
    ),
    (
        '80000000-0000-0000-0000-000000000004',
        'bakpia-jogja-yield-substitusi',
        'Standar Produksi & Yield Loss Bakpia Pathok Jogja',
        'bakpia_recipe',
        'Standar Operasional Dapur Bakpia Pathok Yogyakarta',
        ARRAY['bakpia', 'keju', 'kacang hijau', 'kumbu', 'cokelat', 'tepung', 'mentega', 'yield', 'panggang', 'substitusi'],
        'Produksi Bakpia Pathok (isi 15–20 pcs/box) mengalami penyusutan panggang (yield loss) sekitar 5%–8% dari berat adonan basah. Komponen biaya terbesar biasanya keju cheddar, mentega/butter, dan kacang hijau kupas. Saat harga mentega atau keju naik >10%, dapur dapat melakukan blending 70:30 dengan margarin premium tanpa mengubah tekstur renyah kulit bakpia.'
    ),
    (
        '80000000-0000-0000-0000-000000000005',
        'pos-upsell-bundling-oleh-oleh',
        'Strategi Upselling & Bundling Kasir POS Oleh-oleh',
        'pos_upsell',
        'Playbook Peningkatan Average Order Value (AOV) UMKM Jogja',
        ARRAY['upsell', 'bundling', 'kasir', 'pos', 'wedang uwuh', 'paket', 'oleh-oleh', 'pelengkap', 'aov'],
        'Penawaran add-on di kasir POS paling efektif ketika menggabungkan produk utama (misal Bakpia Keju atau Bakpia Kacang Hijau) dengan produk pelengkap lintas kategori bermargin tinggi seperti Wedang Uwuh atau varian rasa klasik. Skrip penawaran singkat yang menyebutkan harga satuan ringan meningkatkan konversi add-on hingga 15%–25%.'
    )
ON CONFLICT (slug) DO NOTHING;

-- AI Feedback Loop (👍/👎 + user correction note)
CREATE TABLE IF NOT EXISTS ai_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id UUID REFERENCES ai_action_proposals(id) ON DELETE SET NULL,
    user_message TEXT NOT NULL,
    ai_reply TEXT NOT NULL,
    rating TEXT NOT NULL CHECK (rating IN ('up', 'down')),
    correction_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_feedback_rating_created
    ON ai_feedback (rating, created_at DESC);
