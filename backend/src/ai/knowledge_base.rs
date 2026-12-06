use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Value, json};
use sqlx::{PgPool, Row};
use utoipa::ToSchema;
use uuid::Uuid;

fn deserialize_i64_lenient<'de, D>(deserializer: D) -> Result<i64, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Value::deserialize(deserializer)?;
    match v {
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(i)
            } else if let Some(f) = n.as_f64() {
                Ok(f.round() as i64)
            } else {
                Ok(0)
            }
        }
        Value::Null => Ok(0),
        _ => Err(serde::de::Error::custom("expected number or null")),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ParsedAiItem {
    #[serde(default)]
    pub matched_id: Option<Uuid>,
    pub name: String,
    #[serde(default)]
    pub qty: f64,
    #[serde(default)]
    pub unit: String,
    #[serde(default, deserialize_with = "deserialize_i64_lenient")]
    pub unit_price: i64,
    #[serde(default, deserialize_with = "deserialize_i64_lenient")]
    pub total_price: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RagCitation {
    pub id: Uuid,
    pub title: String,
    pub category: String,
    pub source_ref: String,
    pub snippet: String,
    pub score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ChatTurn {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StructuredAiDecision {
    pub intent: String,
    #[serde(default)]
    pub parser_mode: String,
    #[serde(default)]
    pub confidence: f64,
    #[serde(default)]
    pub normalized_transcript: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub assistant_reply: String,
    #[serde(default)]
    pub requires_confirmation: bool,
    #[serde(default)]
    pub items: Vec<ParsedAiItem>,
    #[serde(default)]
    pub customer_name: Option<String>,
    #[serde(default)]
    pub reminder_time_hhmm: Option<String>,
    #[serde(default)]
    pub reminder_frequency: Option<String>,
    #[serde(default)]
    pub citations: Vec<RagCitation>,
}

#[derive(Debug, Clone)]
pub struct CatalogIngredient {
    pub id: Uuid,
    pub name: String,
    pub unit: String,
    pub current_stock: f64,
    pub min_threshold: f64,
    pub last_unit_price: i64,
}

#[derive(Debug, Clone)]
pub struct CatalogProduct {
    pub id: Uuid,
    pub name: String,
    pub unit: String,
    pub selling_price: i64,
}

#[derive(Debug, Clone, Default)]
pub struct TopSoldItem {
    pub name: String,
    pub qty: f64,
    pub revenue: i64,
}

#[derive(Debug, Clone, Default)]
pub struct SalesSnapshot {
    pub today_sales_count: i64,
    pub today_revenue: i64,
    pub today_profit: i64,
    pub pending_orders_count: i64,
    pub top_sold_today: Vec<TopSoldItem>,
}

#[derive(Debug, Clone)]
pub struct GroundedCatalog {
    pub store_name: String,
    pub target_margin_pct: f64,
    pub demo_time_override: Option<String>,
    pub ingredients: Vec<CatalogIngredient>,
    pub products: Vec<CatalogProduct>,
    pub sales_snapshot: SalesSnapshot,
}

pub async fn load_grounded_catalog(pool: &PgPool) -> Result<GroundedCatalog, sqlx::Error> {
    let store_row = sqlx::query(
        "SELECT store_name, target_margin_pct, demo_time_override FROM store_profiles LIMIT 1",
    )
    .fetch_optional(pool)
    .await?;

    let (store_name, target_margin_pct, demo_time_override) = match store_row {
        Some(r) => (
            r.get::<String, _>("store_name"),
            r.get::<f64, _>("target_margin_pct"),
            r.get::<Option<String>, _>("demo_time_override"),
        ),
        None => ("PawonAI UMKM".to_string(), 35.0, None),
    };

    let ing_rows = sqlx::query(
        r#"
        SELECT id, name, unit, current_stock, min_threshold, last_unit_price
        FROM ingredients
        WHERE deleted_at IS NULL
        ORDER BY name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let ingredients = ing_rows
        .into_iter()
        .map(|r| CatalogIngredient {
            id: r.get("id"),
            name: r.get("name"),
            unit: r.get("unit"),
            current_stock: r.get("current_stock"),
            min_threshold: r.get("min_threshold"),
            last_unit_price: r.get("last_unit_price"),
        })
        .collect();

    let prod_rows = sqlx::query(
        r#"
        SELECT id, name, unit, selling_price
        FROM products
        WHERE deleted_at IS NULL
        ORDER BY name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let products = prod_rows
        .into_iter()
        .map(|r| CatalogProduct {
            id: r.get("id"),
            name: r.get("name"),
            unit: r.get("unit"),
            selling_price: r.get("selling_price"),
        })
        .collect();

    let sales_row = sqlx::query(
        r#"
        SELECT COUNT(*)::BIGINT AS cnt,
               COALESCE(SUM(total_revenue), 0)::BIGINT AS rev,
               COALESCE(SUM(total_profit), 0)::BIGINT AS prof
        FROM sales
        WHERE deleted_at IS NULL
          AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
        "#,
    )
    .fetch_one(pool)
    .await?;

    let top_rows = sqlx::query(
        r#"
        SELECT p.name,
               COALESCE(SUM(si.qty), 0)::DOUBLE PRECISION AS total_qty,
               COALESCE(SUM(si.subtotal_revenue), 0)::BIGINT AS total_rev
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        JOIN products p ON p.id = si.product_id
        WHERE s.deleted_at IS NULL
          AND (s.created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
        GROUP BY p.name
        ORDER BY total_qty DESC
        LIMIT 5
        "#,
    )
    .fetch_all(pool)
    .await?;

    let pending_orders_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*)::BIGINT FROM orders WHERE deleted_at IS NULL AND status = 'pending'",
    )
    .fetch_one(pool)
    .await?;

    let top_sold_today = top_rows
        .into_iter()
        .map(|r| TopSoldItem {
            name: r.get("name"),
            qty: r.get("total_qty"),
            revenue: r.get("total_rev"),
        })
        .collect();

    Ok(GroundedCatalog {
        store_name,
        target_margin_pct,
        demo_time_override,
        ingredients,
        products,
        sales_snapshot: SalesSnapshot {
            today_sales_count: sales_row.get("cnt"),
            today_revenue: sales_row.get("rev"),
            today_profit: sales_row.get("prof"),
            pending_orders_count,
            top_sold_today,
        },
    })
}

pub fn build_system_instruction(catalog: &GroundedCatalog) -> String {
    let ing_list: Vec<Value> = catalog
        .ingredients
        .iter()
        .map(|i| {
            json!({
                "id": i.id,
                "name": i.name,
                "unit": i.unit,
                "stock": i.current_stock,
                "min": i.min_threshold,
                "price": i.last_unit_price
            })
        })
        .collect();

    let prod_list: Vec<Value> = catalog
        .products
        .iter()
        .map(|p| {
            json!({
                "id": p.id,
                "name": p.name,
                "unit": p.unit,
                "sellingPrice": p.selling_price
            })
        })
        .collect();

    let top_sold_json: Vec<Value> = catalog
        .sales_snapshot
        .top_sold_today
        .iter()
        .map(|t| {
            json!({
                "name": t.name,
                "qty": t.qty,
                "revenue": t.revenue
            })
        })
        .collect();

    format!(
        r#"Kamu adalah PawonAI, Asisten Dapur & Analis Margin UMKM Kuliner Jogja untuk toko "{store}".
Target margin warung: {margin:.1}%. Konteks jam simulasi: {clock}.

ATURAN KNOWLEDGE BASE:
1. Pahami Bahasa Indonesia & Bahasa Jawa (Ngoko/Krama):
   - Kalimat PERINTAH catat kulakan (tuku/kulakan/blonjo + item/qty) -> intent "purchase"
   - Kalimat PERINTAH catat penjualan (payu/laku/keadol + item/qty) -> intent "sale"
   - Kalimat PERINTAH catat pesanan pelanggan (pesen/order/pesenan + nama/item) -> intent "order"
   - Kalimat PERINTAH buat pengingat (elingke/ingatkan/jadwal + jam) -> intent "reminder"
   - Kalimat TANYA stok (stok/sisa/entek/menipis berapa?) -> intent "stock_query" (JANGAN pakai "purchase"/"sale")
   - Kalimat TANYA penjualan/omzet/profit/pesanan (terjual berapa, omzet hari ini, laku berapa, pesanan pending) -> intent "sales_query" (JANGAN pakai "sale", isi items: [])
2. KONTEKS PERCAKAPAN MULTI-TURN (WAJIB):
   - Selalu ingat pesan-pesan sebelumnya dalam riwayat percakapan. Jika pengguna bertanya lanjutan (misal "yang paling laku?", "sisanya berapa?", "berapa totalnya?", "itu tadi gimana?"), jawab merujuk langsung ke topik & angka di pesan sebelumnya.
3. Kamus angka & satuan Jawa:
   - ewu/rb = x1000, seket = 50, satus = 100
   - sekilo/kilo/kg -> konversi ke gr (x1000) bila bahan master memakai satuan gr
   - liter -> konversi ke ml (x1000) bila bahan master memakai satuan ml
4. Sinonim bahan pasar: endog=Telur Ayam, glepung=Tepung Terigu, gulo=Gula Pasir, lengo=Minyak Goreng, kacang ijo=Kacang Hijau, keju=Keju Cheddar, dus/kotak=Dus Bakpia.
5. Selalu petakan item ke UUID master yang ada di katalog berikut.
6. GAYA BAHASA & SUDUT PANDANG (WAJIB):
   - Pengguna yang berbicara denganmu adalah PEMILIK / PENJUAL / KASIR toko "{store}" (BUKAN pembeli/pelanggan).
   - JANGAN pernah menjawab seperti customer service kepada pembeli (DILARANG bilang "Kami menyediakan...", "Mohon maaf kami tidak menjual...").
   - Selalu posisikan diri sebagai asisten operasional internal milik pemilik toko.
   - Gunakan Bahasa Indonesia yang rapi, sopan, jelas, dan langsung pada intinya (hindari bahasa gaul/slang dan hindari mencampur kata Jawa seperti "Nggih/sampun/matur nuwun" jika pengguna memakai Bahasa Indonesia).
7. GUARDRAIL DOMAIN & KLARIFIKASI:
   - Jika pertanyaan di luar domain dapur/UMKM/HPP/stok/kasir/menu/pengingat (misal politik, coding, hiburan), set intent "out_of_scope", requiresConfirmation false, dan arahkan kembali ke fitur PawonAI secara sopan.
   - Jika perintah mutasi (tuku/payu/pesen) ambigu atau confidence < 0.70, set intent "clarification_needed", requiresConfirmation false, dan ajukan 1 pertanyaan klarifikasi singkat.
8. Kembalikan HANYA JSON valid dengan field:
   intent, confidence (0.0-1.0), normalizedTranscript, summary, assistantReply, items ([{{matchedId, name, qty, unit, unitPrice, totalPrice}}]), customerName (nullable), reminderTimeHhmm (nullable), reminderFrequency (nullable).

RINGKASAN PENJUALAN HARI INI (LIVE DB):
- Transaksi hari ini: {sales_cnt} transaksi | Total omzet: Rp{sales_rev} | Estimasi profit: Rp{sales_prof}
- Pesanan pending: {pending_orders} pesanan
- Produk terjual hari ini: {top_sold}

KATALOG BAHAN: {ings}
KATALOG MENU: {prods}"#,
        store = catalog.store_name,
        margin = catalog.target_margin_pct,
        clock = catalog.demo_time_override.as_deref().unwrap_or("Live WIB"),
        sales_cnt = catalog.sales_snapshot.today_sales_count,
        sales_rev = catalog.sales_snapshot.today_revenue,
        sales_prof = catalog.sales_snapshot.today_profit,
        pending_orders = catalog.sales_snapshot.pending_orders_count,
        top_sold = serde_json::to_string(&top_sold_json).unwrap_or_else(|_| "[]".to_string()),
        ings = serde_json::to_string(&ing_list).unwrap_or_else(|_| "[]".to_string()),
        prods = serde_json::to_string(&prod_list).unwrap_or_else(|_| "[]".to_string()),
    )
}

fn normalize_javanese_text(input: &str) -> String {
    let mut s = input.to_lowercase();
    for (from, to) in [
        ("sekilo", "1 kg"),
        ("setengah kilo", "500 gr"),
        ("seperapat", "250 gr"),
        ("sak ons", "100 gr"),
        ("sak liter", "1000 ml"),
        ("seket", "50"),
        ("satus", "100"),
        ("endog", "telur ayam"),
        ("glepung", "tepung terigu"),
        ("gulo", "gula pasir"),
        ("lengo", "minyak goreng"),
        ("kacang ijo", "kacang hijau"),
    ] {
        s = s.replace(from, to);
    }
    s
}

fn extract_numbers_and_price(text: &str) -> (Option<f64>, Option<i64>) {
    let tokens: Vec<&str> = text.split_whitespace().collect();
    let mut numbers: Vec<f64> = Vec::new();
    let mut explicit_total: Option<i64> = None;

    for (idx, tok) in tokens.iter().enumerate() {
        let clean = tok.trim_matches(|c: char| !c.is_ascii_digit() && c != '.');
        if let Ok(val) = clean.parse::<f64>() {
            let next = tokens.get(idx + 1).copied().unwrap_or("");
            if next.starts_with("ewu")
                || next.starts_with("rb")
                || next.starts_with("ribu")
                || tok.ends_with("rb")
                || tok.ends_with('k')
            {
                explicit_total = Some((val * 1000.0).round() as i64);
            } else {
                numbers.push(val);
            }
        }
    }

    let qty = numbers.first().copied();
    let total = explicit_total.or_else(|| {
        numbers
            .get(1)
            .copied()
            .filter(|v| *v >= 500.0)
            .map(|v| v.round() as i64)
    });
    (qty, total)
}

fn match_ingredient<'a>(text: &str, catalog: &'a GroundedCatalog) -> Option<&'a CatalogIngredient> {
    let aliases: [(&str, &str); 7] = [
        ("keju", "keju cheddar"),
        ("telur", "telur ayam"),
        ("tepung", "tepung terigu"),
        ("gula", "gula pasir"),
        ("mentega", "mentega"),
        ("kacang hijau", "kacang hijau"),
        ("dus", "dus bakpia"),
    ];
    for (kw, target) in aliases {
        if text.contains(kw)
            && let Some(found) = catalog
                .ingredients
                .iter()
                .find(|i| i.name.to_lowercase().contains(target))
        {
            return Some(found);
        }
    }
    catalog
        .ingredients
        .iter()
        .find(|i| text.contains(&i.name.to_lowercase()))
}

fn match_product<'a>(text: &str, catalog: &'a GroundedCatalog) -> Option<&'a CatalogProduct> {
    if text.contains("keju")
        && let Some(p) = catalog
            .products
            .iter()
            .find(|p| p.name.to_lowercase().contains("keju"))
    {
        return Some(p);
    }
    if text.contains("kacang")
        && let Some(p) = catalog
            .products
            .iter()
            .find(|p| p.name.to_lowercase().contains("kacang"))
    {
        return Some(p);
    }
    if text.contains("cokelat")
        && let Some(p) = catalog
            .products
            .iter()
            .find(|p| p.name.to_lowercase().contains("cokelat"))
    {
        return Some(p);
    }
    if text.contains("wedang")
        && let Some(p) = catalog
            .products
            .iter()
            .find(|p| p.name.to_lowercase().contains("wedang"))
    {
        return Some(p);
    }
    catalog.products.first()
}

/// Deterministic Javanese + Indonesian fallback parser grounded in live DB catalog.
pub fn parse_javanese_or_indo_fallback(
    raw_text: &str,
    catalog: &GroundedCatalog,
) -> StructuredAiDecision {
    let norm = normalize_javanese_text(raw_text.trim());
    let (raw_qty, explicit_total) = extract_numbers_and_price(&norm);

    if norm.contains("elingke") || norm.contains("ingatkan") || norm.contains("jadwal") {
        let hhmm = norm
            .split_whitespace()
            .find(|w| w.contains(':'))
            .map(str::to_string)
            .or_else(|| Some("05:30".to_string()));
        let freq = if norm.contains("minggu") {
            "mingguan"
        } else {
            "harian"
        };
        return StructuredAiDecision {
            intent: "reminder".to_string(),
            parser_mode: "fallback".to_string(),
            confidence: 0.88,
            normalized_transcript: raw_text.trim().to_string(),
            summary: format!(
                "Buat pengingat {} jam {}",
                freq,
                hhmm.as_deref().unwrap_or("05:30")
            ),
            assistant_reply: format!(
                "Siap! Saya buatkan rencana pengingat {} pukul {} WIB. Klik Setuju untuk menyimpan.",
                freq,
                hhmm.as_deref().unwrap_or("05:30")
            ),
            requires_confirmation: true,
            items: Vec::new(),
            customer_name: None,
            reminder_time_hhmm: hhmm,
            reminder_frequency: Some(freq.to_string()),
            citations: Vec::new(),
        };
    }

    if norm.contains("stok")
        || norm.contains("sisa")
        || norm.contains("entek")
        || norm.contains("menipis")
    {
        let low: Vec<String> = catalog
            .ingredients
            .iter()
            .filter(|i| i.current_stock <= i.min_threshold)
            .map(|i| format!("{} ({} {})", i.name, i.current_stock, i.unit))
            .collect();
        let reply = if low.is_empty() {
            "Semua stok bahan baku masih aman di atas batas minimum.".to_string()
        } else {
            format!("Bahan yang menipis saat ini: {}.", low.join(", "))
        };
        return StructuredAiDecision {
            intent: "stock_query".to_string(),
            parser_mode: "fallback".to_string(),
            confidence: 0.94,
            normalized_transcript: raw_text.trim().to_string(),
            summary: "Cek stok bahan menipis".to_string(),
            assistant_reply: reply,
            requires_confirmation: false,
            items: Vec::new(),
            customer_name: None,
            reminder_time_hhmm: None,
            reminder_frequency: None,
            citations: Vec::new(),
        };
    }

    if norm.contains("payu")
        || norm.contains("laku")
        || norm.contains("terjual")
        || norm.contains("kasir")
    {
        let prod = match_product(&norm, catalog);
        let qty = raw_qty.unwrap_or(1.0).max(1.0);
        if let Some(p) = prod {
            let total = (qty * p.selling_price as f64).round() as i64;
            return StructuredAiDecision {
                intent: "sale".to_string(),
                parser_mode: "fallback".to_string(),
                confidence: 0.90,
                normalized_transcript: raw_text.trim().to_string(),
                summary: format!(
                    "Catat penjualan {} {} {} (Rp{})",
                    qty, p.unit, p.name, total
                ),
                assistant_reply: format!(
                    "Terdeteksi penjualan {} {} {} senilai Rp{}. Klik Setuju untuk catat ke Kasir & potong stok.",
                    qty, p.unit, p.name, total
                ),
                requires_confirmation: true,
                items: vec![ParsedAiItem {
                    matched_id: Some(p.id),
                    name: p.name.clone(),
                    qty,
                    unit: p.unit.clone(),
                    unit_price: p.selling_price,
                    total_price: total,
                }],
                customer_name: None,
                reminder_time_hhmm: None,
                reminder_frequency: None,
                citations: Vec::new(),
            };
        }
    }

    if norm.contains("pesen") || norm.contains("order") {
        let prod = match_product(&norm, catalog);
        let qty = raw_qty.unwrap_or(1.0).max(1.0);
        if let Some(p) = prod {
            let total = (qty * p.selling_price as f64).round() as i64;
            return StructuredAiDecision {
                intent: "order".to_string(),
                parser_mode: "fallback".to_string(),
                confidence: 0.87,
                normalized_transcript: raw_text.trim().to_string(),
                summary: format!("Catat pesanan {} {} {} (Rp{})", qty, p.unit, p.name, total),
                assistant_reply: format!(
                    "Siap, ada pesanan {} {} {} (Rp{}). Klik Setuju untuk masukkan ke Pesanan Masuk.",
                    qty, p.unit, p.name, total
                ),
                requires_confirmation: true,
                items: vec![ParsedAiItem {
                    matched_id: Some(p.id),
                    name: p.name.clone(),
                    qty,
                    unit: p.unit.clone(),
                    unit_price: p.selling_price,
                    total_price: total,
                }],
                customer_name: Some("Pelanggan WA".to_string()),
                reminder_time_hhmm: None,
                reminder_frequency: None,
                citations: Vec::new(),
            };
        }
    }

    if norm.contains("tuku")
        || norm.contains("kulakan")
        || norm.contains("beli")
        || norm.contains("nota")
    {
        let ing = match_ingredient(&norm, catalog);
        if let Some(i) = ing {
            let mut qty = raw_qty.unwrap_or(1.0).max(1.0);
            if norm.contains("kg") && i.unit == "gr" {
                qty *= 1000.0;
            }
            let total =
                explicit_total.unwrap_or_else(|| (qty * i.last_unit_price as f64).round() as i64);
            let unit_price = if qty > 0.0 {
                (total as f64 / qty).round() as i64
            } else {
                i.last_unit_price
            };
            return StructuredAiDecision {
                intent: "purchase".to_string(),
                parser_mode: "fallback".to_string(),
                confidence: 0.91,
                normalized_transcript: raw_text.trim().to_string(),
                summary: format!("Catat kulakan {} {} {} (Rp{})", qty, i.unit, i.name, total),
                assistant_reply: format!(
                    "Terdeteksi kulakan {} {} {} total Rp{} (Rp{}/{}). Klik Setuju untuk tambah stok.",
                    qty, i.unit, i.name, total, unit_price, i.unit
                ),
                requires_confirmation: true,
                items: vec![ParsedAiItem {
                    matched_id: Some(i.id),
                    name: i.name.clone(),
                    qty,
                    unit: i.unit.clone(),
                    unit_price,
                    total_price: total,
                }],
                customer_name: None,
                reminder_time_hhmm: None,
                reminder_frequency: None,
                citations: Vec::new(),
            };
        }
    }

    StructuredAiDecision {
        intent: "unknown".to_string(),
        parser_mode: "fallback".to_string(),
        confidence: 0.4,
        normalized_transcript: raw_text.trim().to_string(),
        summary: "Perlu klarifikasi perintah".to_string(),
        assistant_reply: "Coba sebutkan contoh: 'tuku keju 200 gr 22 ewu', 'payu bakpia keju 2', atau 'cek stok menipis'.".to_string(),
        requires_confirmation: false,
        items: Vec::new(),
        customer_name: None,
        reminder_time_hhmm: None,
        reminder_frequency: None,
        citations: Vec::new(),
    }
}

/// Retrieve top-K culinary HPP, Food Cost Ratio, Menu Engineering, or Bakpia recipe chunks from PostgreSQL.
pub async fn retrieve_knowledge_chunks(
    pool: &PgPool,
    query: &str,
    top_k: usize,
) -> Result<Vec<RagCitation>, sqlx::Error> {
    let rows = sqlx::query(
        r#"
        SELECT id, title, category, source_ref, keywords, content
        FROM knowledge_chunks
        "#,
    )
    .fetch_all(pool)
    .await?;

    let q_lower = query.to_lowercase();
    let q_tokens: Vec<String> = q_lower
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.len() >= 2)
        .map(ToString::to_string)
        .collect();

    let mut scored: Vec<(f64, RagCitation)> = rows
        .into_iter()
        .filter_map(|r| {
            let id: Uuid = r.get("id");
            let title: String = r.get("title");
            let category: String = r.get("category");
            let source_ref: String = r.get("source_ref");
            let keywords: Vec<String> = r.get("keywords");
            let content: String = r.get("content");

            let title_l = title.to_lowercase();
            let content_l = content.to_lowercase();

            let mut score: f64 = 0.0;
            for kw in &keywords {
                let kw_l = kw.to_lowercase();
                if q_lower.contains(&kw_l) {
                    score += 3.0;
                }
            }
            for tok in &q_tokens {
                if title_l.contains(tok) {
                    score += 2.0;
                }
                if content_l.contains(tok) {
                    score += 1.0;
                }
            }

            if score <= 0.0 {
                return None;
            }

            let snippet = if content.chars().count() > 220 {
                let s: String = content.chars().take(217).collect();
                format!("{s}...")
            } else {
                content
            };

            Some((
                score,
                RagCitation {
                    id,
                    title,
                    category,
                    source_ref,
                    snippet,
                    score: (score * 100.0).round() / 100.0,
                },
            ))
        })
        .collect();

    scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    Ok(scored.into_iter().take(top_k).map(|(_, c)| c).collect())
}

fn is_out_of_scope_query(text: &str) -> bool {
    let lower = text.to_lowercase();
    let domain_keywords = [
        "bakpia",
        "keju",
        "kacang",
        "cokelat",
        "kumbu",
        "wedang",
        "stok",
        "bahan",
        "hpp",
        "margin",
        "food cost",
        "menu",
        "kasir",
        "pos",
        "jual",
        "payu",
        "laku",
        "tuku",
        "beli",
        "kulakan",
        "blonjo",
        "pesen",
        "order",
        "elingke",
        "ingatkan",
        "jadwal",
        "resep",
        "warung",
        "toko",
        "omzet",
        "profit",
        "untung",
        "rugi",
        "tepung",
        "gula",
        "mentega",
        "telur",
        "minyak",
        "kemasan",
        "dus",
        "star",
        "plowhorse",
        "puzzle",
        "dog",
        "upsell",
        "bundling",
        "harga",
        "modal",
        "supplier",
        "nota",
    ];
    if domain_keywords.iter().any(|k| lower.contains(k)) {
        return false;
    }

    let off_topic_keywords = [
        "presiden",
        "politik",
        "pemilu",
        "partai",
        "saham",
        "crypto",
        "bitcoin",
        "coding",
        "python",
        "rust",
        "javascript",
        "html",
        "cuaca",
        "sepak bola",
        "bola",
        "film",
        "pacar",
        "jodoh",
        "zodiak",
        "artis",
        "gosip",
    ];
    off_topic_keywords.iter().any(|k| lower.contains(k))
}

fn build_clarification_decision(raw_text: &str, message: &str) -> StructuredAiDecision {
    StructuredAiDecision {
        intent: "clarification_needed".to_string(),
        parser_mode: "guardrail".to_string(),
        confidence: 0.55,
        normalized_transcript: raw_text.trim().to_string(),
        summary: "Butuh klarifikasi sebelum eksekusi".to_string(),
        assistant_reply: message.to_string(),
        requires_confirmation: false,
        items: Vec::new(),
        customer_name: None,
        reminder_time_hhmm: None,
        reminder_frequency: None,
        citations: Vec::new(),
    }
}

/// Calls Gemini 2.5 Flash structured JSON endpoint with RAG citations, guardrails, and multi-turn history;
/// falls back gracefully if key is absent or request fails.
#[allow(clippy::too_many_arguments)]
pub async fn analyze_with_gemini_or_fallback(
    http: &reqwest::Client,
    pool: Option<&PgPool>,
    api_key: Option<&str>,
    model: &str,
    prompt_text: &str,
    inline_media: Option<(&str, &str)>,
    history: &[ChatTurn],
    catalog: &GroundedCatalog,
) -> StructuredAiDecision {
    // 1. Out-of-Scope Guardrail
    if is_out_of_scope_query(prompt_text) {
        return StructuredAiDecision {
            intent: "out_of_scope".to_string(),
            parser_mode: "guardrail".to_string(),
            confidence: 0.95,
            normalized_transcript: prompt_text.trim().to_string(),
            summary: "Pertanyaan di luar domain PawonAI".to_string(),
            assistant_reply: "Maaf, saya khusus membantu operasional PawonAI (kulakan bahan, cek stok, HPP & Food Cost Ratio, Menu Engineering, pesanan, kasir POS, dan pengingat dapur). Ada yang bisa dibantu seputar warung hari ini?".to_string(),
            requires_confirmation: false,
            items: Vec::new(),
            customer_name: None,
            reminder_time_hhmm: None,
            reminder_frequency: None,
            citations: Vec::new(),
        };
    }

    // 2. Retrieve RAG citations from knowledge_chunks (if DB pool is provided)
    let citations = if let Some(p) = pool {
        retrieve_knowledge_chunks(p, prompt_text, 3)
            .await
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    // 3. Merge recent user history context for follow-up corrections ("Bukan keju, maksudku kacang hijau 3 box")
    let lower_prompt = prompt_text.to_lowercase();
    let effective_prompt = if (lower_prompt.contains("bukan ")
        || lower_prompt.contains("maksudku")
        || lower_prompt.contains("ganti "))
        && let Some(prev_user) = history.iter().rev().find(|t| t.role == "user")
    {
        format!("{} {}", prev_user.content, prompt_text)
    } else {
        prompt_text.to_string()
    };

    if let Some(key) = api_key.map(str::trim).filter(|k| !k.is_empty()) {
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        );

        let mut rag_block = String::new();
        if !citations.is_empty() {
            rag_block.push_str("\n\nREFERENSI LITERATUR (RAG KNOWLEDGE BASE):\n");
            for c in &citations {
                rag_block.push_str(&format!(
                    "- [{}] {}: {}\n",
                    c.source_ref, c.title, c.snippet
                ));
            }
        }

        let mut contents: Vec<Value> = Vec::new();
        for turn in history.iter().rev().take(8).rev() {
            let role = if turn.role == "assistant" || turn.role == "model" {
                "model"
            } else {
                "user"
            };
            contents.push(json!({
                "role": role,
                "parts": [{ "text": turn.content }]
            }));
        }

        let mut parts = vec![json!({ "text": prompt_text })];
        if let Some((mime_type, b64_data)) = inline_media {
            parts.push(json!({
                "inline_data": {
                    "mime_type": mime_type,
                    "data": b64_data
                }
            }));
        }
        contents.push(json!({
            "role": "user",
            "parts": parts
        }));

        let sys_prompt = format!("{}{}", build_system_instruction(catalog), rag_block);
        let body = json!({
            "system_instruction": {
                "parts": [{ "text": sys_prompt }]
            },
            "contents": contents,
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json"
            }
        });

        match http.post(&url).json(&body).send().await {
            Ok(resp) => {
                let status = resp.status();
                if status.is_success() {
                    if let Ok(json_val) = resp.json::<Value>().await {
                        if let Some(raw_text) =
                            json_val["candidates"][0]["content"]["parts"][0]["text"].as_str()
                        {
                            // Strip optional markdown code fences if Gemini wraps JSON
                            let cleaned = raw_text
                                .trim()
                                .trim_start_matches("```json")
                                .trim_start_matches("```")
                                .trim_end_matches("```")
                                .trim();
                            match serde_json::from_str::<StructuredAiDecision>(cleaned) {
                                Ok(mut parsed) => {
                                    parsed.parser_mode = "gemini".to_string();
                                    parsed.citations = citations;
                                    if parsed.confidence < 0.70
                                        && matches!(
                                            parsed.intent.as_str(),
                                            "purchase" | "sale" | "order" | "reminder"
                                        )
                                    {
                                        let mut clar = build_clarification_decision(
                                            prompt_text,
                                            &parsed.assistant_reply,
                                        );
                                        clar.citations = parsed.citations;
                                        return clar;
                                    }
                                    let has_items = !parsed.items.is_empty();
                                    parsed.requires_confirmation = match parsed.intent.as_str() {
                                        "purchase" | "sale" | "order" => has_items,
                                        "reminder" => true,
                                        _ => false,
                                    };
                                    return parsed;
                                }
                                Err(e) => {
                                    tracing::warn!(error = %e, raw = %cleaned, "Gemini JSON parse failed");
                                }
                            }
                        } else {
                            tracing::warn!(body = %json_val, "Gemini response missing text part");
                        }
                    }
                } else {
                    let err_body = resp.text().await.unwrap_or_default();
                    tracing::warn!(%status, body = %err_body, "Gemini API returned non-success status");
                }
            }
            Err(e) => {
                use std::error::Error as _;
                tracing::warn!(
                    is_connect = e.is_connect(),
                    is_timeout = e.is_timeout(),
                    source = ?e.source(),
                    "Gemini HTTP request failed for model {model}"
                );
            }
        }
    }

    let mut fallback = parse_javanese_or_indo_fallback(&effective_prompt, catalog);

    // 4. Clarification loop if actionable mutation has low confidence or missing items
    let looks_like_action = [
        "catat", "pesanan", "pesen", "order", "tuku", "beli", "kulakan", "blonjo", "payu", "laku",
        "jual",
    ]
    .iter()
    .any(|kw| lower_prompt.contains(kw));
    if fallback.confidence < 0.70
        && (matches!(fallback.intent.as_str(), "purchase" | "sale" | "order")
            || (fallback.intent == "unknown" && looks_like_action))
        && fallback.items.is_empty()
    {
        let mut clar = build_clarification_decision(
            prompt_text,
            "Perintah masih kurang spesifik (nama bahan/produk & jumlah belum jelas). Contoh: 'payu bakpia kacang hijau 3 box' atau 'tuku keju 500 gr 55 ewu'.",
        );
        clar.citations = citations;
        return clar;
    }

    // 5. If fallback didn't match a transactional intent but RAG literature matched, answer as RAG advisor!
    if fallback.intent == "unknown" && !citations.is_empty() {
        fallback.intent = "knowledge_advice".to_string();
        fallback.confidence = 0.88;
        fallback.summary = format!("Jawaban berbasis literatur: {}", citations[0].title);
        fallback.assistant_reply = format!(
            "{} (Sumber: {}).",
            citations[0].snippet, citations[0].source_ref
        );
    }

    fallback.citations = citations;
    fallback
}
