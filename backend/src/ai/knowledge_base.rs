use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{PgPool, Row};
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ParsedAiItem {
    pub matched_id: Option<Uuid>,
    pub name: String,
    pub qty: f64,
    pub unit: String,
    pub unit_price: i64,
    pub total_price: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StructuredAiDecision {
    pub intent: String,
    pub parser_mode: String,
    pub confidence: f64,
    pub normalized_transcript: String,
    pub summary: String,
    pub assistant_reply: String,
    pub requires_confirmation: bool,
    pub items: Vec<ParsedAiItem>,
    pub customer_name: Option<String>,
    pub reminder_time_hhmm: Option<String>,
    pub reminder_frequency: Option<String>,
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

#[derive(Debug, Clone)]
pub struct GroundedCatalog {
    pub store_name: String,
    pub target_margin_pct: f64,
    pub demo_time_override: Option<String>,
    pub ingredients: Vec<CatalogIngredient>,
    pub products: Vec<CatalogProduct>,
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

    Ok(GroundedCatalog {
        store_name,
        target_margin_pct,
        demo_time_override,
        ingredients,
        products,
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

    format!(
        r#"Kamu adalah PawonAI, Asisten Dapur & Analis Margin UMKM Kuliner Jogja untuk toko "{store}".
Target margin warung: {margin:.1}%. Konteks jam simulasi: {clock}.

ATURAN KNOWLEDGE BASE:
1. Pahami Bahasa Indonesia & Bahasa Jawa (Ngoko/Krama):
   - tuku/kulakan/blonjo -> intent "purchase"
   - payu/laku/keadol/terjual -> intent "sale"
   - pesen/order/pesenan -> intent "order"
   - elingke/ingatkan/jadwal -> intent "reminder"
   - stok/sisa/entek/menipis -> intent "stock_query"
2. Kamus angka & satuan Jawa:
   - ewu/rb = x1000, seket = 50, satus = 100
   - sekilo/kilo/kg -> konversi ke gr (x1000) bila bahan master memakai satuan gr
   - liter -> konversi ke ml (x1000) bila bahan master memakai satuan ml
3. Sinonim bahan pasar: endog=Telur Ayam, glepung=Tepung Terigu, gulo=Gula Pasir, lengo=Minyak Goreng, kacang ijo=Kacang Hijau, keju=Keju Cheddar, dus/kotak=Dus Bakpia.
4. Selalu petakan item ke UUID master yang ada di katalog berikut.
5. Kembalikan HANYA JSON valid dengan field:
   intent, confidence (0.0-1.0), normalizedTranscript, summary, assistantReply, items ([{{matchedId, name, qty, unit, unitPrice, totalPrice}}]), customerName (nullable), reminderTimeHhmm (nullable), reminderFrequency (nullable).

KATALOG BAHAN: {ings}
KATALOG MENU: {prods}"#,
        store = catalog.store_name,
        margin = catalog.target_margin_pct,
        clock = catalog.demo_time_override.as_deref().unwrap_or("Live WIB"),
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
    }
}

/// Calls Gemini 2.5 Flash structured JSON endpoint; falls back gracefully if key is absent or request fails.
pub async fn analyze_with_gemini_or_fallback(
    http: &reqwest::Client,
    api_key: Option<&str>,
    model: &str,
    prompt_text: &str,
    inline_media: Option<(&str, &str)>,
    catalog: &GroundedCatalog,
) -> StructuredAiDecision {
    let Some(key) = api_key.map(str::trim).filter(|k| !k.is_empty()) else {
        return parse_javanese_or_indo_fallback(prompt_text, catalog);
    };

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
    );

    let mut parts = vec![json!({ "text": prompt_text })];
    if let Some((mime_type, b64_data)) = inline_media {
        parts.push(json!({
            "inline_data": {
                "mime_type": mime_type,
                "data": b64_data
            }
        }));
    }

    let body = json!({
        "system_instruction": {
            "parts": [{ "text": build_system_instruction(catalog) }]
        },
        "contents": [{ "parts": parts }],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json"
        }
    });

    let Ok(resp) = http.post(&url).json(&body).send().await else {
        return parse_javanese_or_indo_fallback(prompt_text, catalog);
    };
    if !resp.status().is_success() {
        return parse_javanese_or_indo_fallback(prompt_text, catalog);
    }
    let Ok(json_val) = resp.json::<Value>().await else {
        return parse_javanese_or_indo_fallback(prompt_text, catalog);
    };
    let Some(raw_text) = json_val["candidates"][0]["content"]["parts"][0]["text"].as_str() else {
        return parse_javanese_or_indo_fallback(prompt_text, catalog);
    };

    if let Ok(mut parsed) = serde_json::from_str::<StructuredAiDecision>(raw_text) {
        parsed.parser_mode = "gemini".to_string();
        parsed.requires_confirmation = matches!(
            parsed.intent.as_str(),
            "purchase" | "sale" | "order" | "reminder"
        );
        return parsed;
    }

    parse_javanese_or_indo_fallback(prompt_text, catalog)
}
