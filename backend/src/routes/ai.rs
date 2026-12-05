use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use chrono::Utc;
use serde_json::{Value, json};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    ai::knowledge_base::{
        StructuredAiDecision, analyze_with_gemini_or_fallback, load_grounded_catalog,
    },
    error::{AppError, ErrorResponse},
    models::{
        ai_realtime::{
            AiCommandResponse, AiFeedbackDto, AiFeedbackPayload, AiFeedbackResponse, AiInsightsDto,
            AiInsightsResponse, AiProposalActionResponse, AiProposalDto, AiProposalListResponse,
            CopilotPayload, ProposalListQuery, RealtimeEvent, ScanReceiptPayload,
            VoiceCommandPayload,
        },
        analytics::{PosSuggestPayload, PosSuggestResponse, PosSuggestionItem},
        calc_total_pages, clamp_pagination,
    },
    routes::{
        auth::authenticate_user, notifications::insert_and_broadcast_notification,
        store::record_activity_log,
    },
    state::AppState,
};

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

fn map_proposal_row(row: &sqlx::postgres::PgRow) -> AiProposalDto {
    AiProposalDto {
        id: row.get("id"),
        intent: row.get("intent"),
        parser_mode: row.get("parser_mode"),
        confidence: row.get("confidence"),
        transcript: row.get("transcript"),
        summary: row.get("summary"),
        assistant_reply: row.get("assistant_reply"),
        payload_json: row.get("payload_json"),
        status: row.get("status"),
        executed_entity_id: row.get("executed_entity_id"),
        created_at: row.get("created_at"),
        resolved_at: row.get("resolved_at"),
    }
}

async fn save_proposal(
    pool: &PgPool,
    transcript: &str,
    decision: &StructuredAiDecision,
) -> Result<AiProposalDto, AppError> {
    let payload_json = serde_json::to_value(decision)
        .map_err(|e| AppError::Internal(format!("Serialize proposal failed: {e}")))?;

    let row = sqlx::query(
        r#"
        INSERT INTO ai_action_proposals
            (intent, parser_mode, confidence, transcript, summary, assistant_reply, payload_json, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        RETURNING id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
                  payload_json, status, executed_entity_id, created_at, resolved_at
        "#,
    )
    .bind(&decision.intent)
    .bind(&decision.parser_mode)
    .bind(decision.confidence)
    .bind(transcript)
    .bind(&decision.summary)
    .bind(&decision.assistant_reply)
    .bind(payload_json)
    .fetch_one(pool)
    .await?;

    Ok(map_proposal_row(&row))
}

async fn execute_decision_in_db(
    state: &AppState,
    pool: &PgPool,
    decision: &StructuredAiDecision,
) -> Result<Option<Uuid>, AppError> {
    match decision.intent.as_str() {
        "purchase" => {
            if decision.items.is_empty() {
                return Err(AppError::BadRequest(
                    "Tidak ada item kulakan untuk dieksekusi".to_string(),
                ));
            }
            let mut tx = pool.begin().await?;
            let purchase_id: Uuid = sqlx::query_scalar(
                "INSERT INTO purchases (source_type, raw_transcript, total_spent) VALUES ('voice_note', $1, 0) RETURNING id",
            )
            .bind(&decision.normalized_transcript)
            .fetch_one(&mut *tx)
            .await?;

            let mut total_spent: i64 = 0;
            for item in &decision.items {
                let ing_id = item.matched_id.ok_or_else(|| {
                    AppError::BadRequest(format!("Bahan '{}' belum terdaftar di master", item.name))
                })?;
                let prev_price: i64 = sqlx::query_scalar(
                    "SELECT last_unit_price FROM ingredients WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(ing_id)
                .fetch_optional(&mut *tx)
                .await?
                .ok_or_else(|| AppError::BadRequest("Bahan tidak ditemukan".to_string()))?;

                let delta_pct = if prev_price > 0 {
                    (((item.unit_price - prev_price) as f64 / prev_price as f64) * 10000.0).round()
                        / 100.0
                } else {
                    0.0
                };
                total_spent += item.total_price.max(0);

                sqlx::query(
                    r#"
                    INSERT INTO purchase_items (purchase_id, ingredient_id, qty, unit_price, previous_unit_price, price_delta_pct)
                    VALUES ($1, $2, $3, $4, $5, $6)
                    "#,
                )
                .bind(purchase_id)
                .bind(ing_id)
                .bind(item.qty.max(0.001))
                .bind(item.unit_price.max(0))
                .bind(prev_price)
                .bind(delta_pct)
                .execute(&mut *tx)
                .await?;

                sqlx::query(
                    r#"
                    UPDATE ingredients
                    SET current_stock = current_stock + $1,
                        previous_unit_price = last_unit_price,
                        last_unit_price = $2,
                        updated_at = NOW()
                    WHERE id = $3
                    "#,
                )
                .bind(item.qty.max(0.001))
                .bind(item.unit_price.max(0))
                .bind(ing_id)
                .execute(&mut *tx)
                .await?;
            }

            sqlx::query("UPDATE purchases SET total_spent = $1, updated_at = NOW() WHERE id = $2")
                .bind(total_spent)
                .bind(purchase_id)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;

            record_activity_log(
                pool,
                "belanja",
                "Tambah",
                "Kulakan via PawonAI",
                &decision.summary,
                total_spent,
            )
            .await?;
            let _ = insert_and_broadcast_notification(
                state,
                pool,
                "ai_action",
                "Kulakan AI Disetujui",
                &decision.summary,
            )
            .await;

            Ok(Some(purchase_id))
        }
        "sale" => {
            if decision.items.is_empty() {
                return Err(AppError::BadRequest(
                    "Tidak ada menu penjualan untuk dieksekusi".to_string(),
                ));
            }
            let mut tx = pool.begin().await?;
            let sale_id: Uuid = sqlx::query_scalar(
                "INSERT INTO sales (note, total_revenue, total_hpp, total_profit) VALUES ($1, 0, 0, 0) RETURNING id",
            )
            .bind(&decision.normalized_transcript)
            .fetch_one(&mut *tx)
            .await?;

            let mut total_revenue: i64 = 0;
            let mut total_hpp: i64 = 0;
            for item in &decision.items {
                let prod_id = item.matched_id.ok_or_else(|| {
                    AppError::BadRequest(format!("Menu '{}' belum terdaftar", item.name))
                })?;
                let qty = item.qty.max(1.0);
                let unit_price: i64 = sqlx::query_scalar(
                    "SELECT selling_price FROM products WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(prod_id)
                .fetch_optional(&mut *tx)
                .await?
                .ok_or_else(|| AppError::BadRequest("Menu tidak ditemukan".to_string()))?;

                let recipe_rows = sqlx::query(
                    r#"
                    SELECT r.ingredient_id, r.qty_per_unit, i.last_unit_price
                    FROM product_recipes r
                    JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
                    WHERE r.product_id = $1
                    "#,
                )
                .bind(prod_id)
                .fetch_all(&mut *tx)
                .await?;

                let mut unit_hpp: i64 = 0;
                for r in recipe_rows {
                    let ing_id: Uuid = r.get("ingredient_id");
                    let qpu: f64 = r.get("qty_per_unit");
                    let price: i64 = r.get("last_unit_price");
                    unit_hpp += (qpu * price as f64).round() as i64;
                    sqlx::query(
                        "UPDATE ingredients SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() WHERE id = $2",
                    )
                    .bind(qty * qpu)
                    .bind(ing_id)
                    .execute(&mut *tx)
                    .await?;
                }

                let sub_rev = (qty * unit_price as f64).round() as i64;
                let sub_hpp = (qty * unit_hpp as f64).round() as i64;
                total_revenue += sub_rev;
                total_hpp += sub_hpp;

                sqlx::query(
                    r#"
                    INSERT INTO sale_items (sale_id, product_id, qty, unit_price, unit_hpp, subtotal_revenue, subtotal_hpp, subtotal_profit)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    "#,
                )
                .bind(sale_id)
                .bind(prod_id)
                .bind(qty)
                .bind(unit_price)
                .bind(unit_hpp)
                .bind(sub_rev)
                .bind(sub_hpp)
                .bind(sub_rev - sub_hpp)
                .execute(&mut *tx)
                .await?;
            }

            let total_profit = total_revenue - total_hpp;
            sqlx::query(
                "UPDATE sales SET total_revenue = $1, total_hpp = $2, total_profit = $3, updated_at = NOW() WHERE id = $4",
            )
            .bind(total_revenue)
            .bind(total_hpp)
            .bind(total_profit)
            .bind(sale_id)
            .execute(&mut *tx)
            .await?;
            tx.commit().await?;

            record_activity_log(
                pool,
                "kasir",
                "Transaksi",
                "Penjualan via PawonAI",
                &decision.summary,
                total_revenue,
            )
            .await?;
            let _ = insert_and_broadcast_notification(
                state,
                pool,
                "ai_action",
                "Penjualan AI Dicatat",
                &decision.summary,
            )
            .await;

            Ok(Some(sale_id))
        }
        "order" => {
            if decision.items.is_empty() {
                return Err(AppError::BadRequest(
                    "Tidak ada item pesanan untuk dieksekusi".to_string(),
                ));
            }
            let customer = decision
                .customer_name
                .as_deref()
                .unwrap_or("Pelanggan WA")
                .to_string();
            let mut tx = pool.begin().await?;
            let order_id: Uuid = sqlx::query_scalar(
                "INSERT INTO orders (customer_name, raw_text, total_amount, status) VALUES ($1, $2, 0, 'pending') RETURNING id",
            )
            .bind(&customer)
            .bind(&decision.normalized_transcript)
            .fetch_one(&mut *tx)
            .await?;

            let mut total_amount: i64 = 0;
            for item in &decision.items {
                let prod_id = item.matched_id.ok_or_else(|| {
                    AppError::BadRequest(format!("Menu '{}' belum terdaftar", item.name))
                })?;
                let qty = item.qty.max(1.0);
                let price: i64 = sqlx::query_scalar(
                    "SELECT selling_price FROM products WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(prod_id)
                .fetch_optional(&mut *tx)
                .await?
                .ok_or_else(|| AppError::BadRequest("Menu tidak ditemukan".to_string()))?;
                let subtotal = (qty * price as f64).round() as i64;
                total_amount += subtotal;
                sqlx::query(
                    "INSERT INTO order_items (order_id, product_id, qty, subtotal) VALUES ($1, $2, $3, $4)",
                )
                .bind(order_id)
                .bind(prod_id)
                .bind(qty)
                .bind(subtotal)
                .execute(&mut *tx)
                .await?;
            }
            sqlx::query("UPDATE orders SET total_amount = $1, updated_at = NOW() WHERE id = $2")
                .bind(total_amount)
                .bind(order_id)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;

            record_activity_log(
                pool,
                "kasir",
                "Tambah",
                "Order via PawonAI",
                &decision.summary,
                total_amount,
            )
            .await?;
            Ok(Some(order_id))
        }
        "reminder" => {
            let hhmm = decision
                .reminder_time_hhmm
                .as_deref()
                .unwrap_or("05:30")
                .to_string();
            let freq = decision
                .reminder_frequency
                .as_deref()
                .unwrap_or("harian")
                .to_string();
            let rem_id: Uuid = sqlx::query_scalar(
                r#"
                INSERT INTO pawon_reminders (title, schedule_hhmm, frequency, reminder_type, is_active)
                VALUES ($1, $2, $3, 'custom', TRUE)
                RETURNING id
                "#,
            )
            .bind(&decision.summary)
            .bind(&hhmm)
            .bind(&freq)
            .fetch_one(pool)
            .await?;

            record_activity_log(
                pool,
                "sistem",
                "Tambah",
                "Pengingat via PawonAI",
                &decision.summary,
                0,
            )
            .await?;
            let _ = crate::routes::notifications::evaluate_new_reminder_against_clock(
                state,
                pool,
                rem_id,
            )
            .await;
            Ok(Some(rem_id))
        }
        _ => Ok(None),
    }
}

async fn process_ai_decision(
    state: &AppState,
    pool: &PgPool,
    transcript: &str,
    decision: StructuredAiDecision,
    auto_execute: bool,
) -> Result<AiCommandResponse, AppError> {
    if !decision.requires_confirmation {
        return Ok(AiCommandResponse {
            success: true,
            executed: false,
            proposal: None,
            decision,
        });
    }

    let mut proposal = save_proposal(pool, transcript, &decision).await?;
    let mut executed = false;

    if auto_execute {
        let entity_id = execute_decision_in_db(state, pool, &decision).await?;
        let updated = sqlx::query(
            r#"
            UPDATE ai_action_proposals
            SET status = 'accepted', executed_entity_id = $1, resolved_at = NOW()
            WHERE id = $2
            RETURNING id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
                      payload_json, status, executed_entity_id, created_at, resolved_at
            "#,
        )
        .bind(entity_id)
        .bind(proposal.id)
        .fetch_one(pool)
        .await?;
        proposal = map_proposal_row(&updated);
        executed = true;
    } else {
        state.publish_realtime(RealtimeEvent {
            event_type: "ai_proposal".to_string(),
            domain: decision.intent.clone(),
            message: format!("Menunggu persetujuan: {}", decision.summary),
            invalidate_keys: vec!["ai-proposals".to_string()],
            timestamp: Utc::now(),
        });
    }

    Ok(AiCommandResponse {
        success: true,
        executed,
        proposal: Some(proposal),
        decision,
    })
}

/// Process Javanese/Indonesian voice or text command with HITL Action Proposal support.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/voice-command",
    tag = "AI",
    request_body = VoiceCommandPayload,
    responses(
        (status = 200, description = "Structured AI intent & HITL proposal", body = AiCommandResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn ai_voice_command(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<VoiceCommandPayload>,
) -> Result<Json<AiCommandResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let transcript = payload.transcript.unwrap_or_default().trim().to_string();
    let inline_media = payload
        .audio_base64
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|b64| (payload.mime_type.as_deref().unwrap_or("audio/webm"), b64));

    if transcript.is_empty() && inline_media.is_none() {
        return Err(AppError::BadRequest(
            "transcript atau audioBase64 wajib diisi".to_string(),
        ));
    }

    let prompt = if transcript.is_empty() {
        "Transkripsikan audio ucapan pelaku UMKM Jogja ini lalu petakan ke intent dan katalog."
    } else {
        transcript.as_str()
    };

    let catalog = load_grounded_catalog(pool).await?;
    let decision = analyze_with_gemini_or_fallback(
        &state.http,
        Some(pool),
        state.config.gemini_api_key.as_deref(),
        &state.config.gemini_model,
        prompt,
        inline_media,
        &[],
        &catalog,
    )
    .await;

    let res = process_ai_decision(
        &state,
        pool,
        &transcript,
        decision,
        payload.auto_execute.unwrap_or(false),
    )
    .await?;

    Ok(Json(res))
}

/// Scan a purchase receipt photo (or OCR hint) into a structured kulakan proposal.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/scan-receipt",
    tag = "AI",
    request_body = ScanReceiptPayload,
    responses(
        (status = 200, description = "Parsed receipt & HITL proposal", body = AiCommandResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse)
    )
)]
pub async fn ai_scan_receipt(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<ScanReceiptPayload>,
) -> Result<Json<AiCommandResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let hint = payload.ocr_hint.unwrap_or_default().trim().to_string();
    let inline_media = payload
        .image_base64
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|b64| (payload.mime_type.as_deref().unwrap_or("image/jpeg"), b64));

    if hint.is_empty() && inline_media.is_none() {
        return Err(AppError::BadRequest(
            "imageBase64 atau ocrHint wajib diisi".to_string(),
        ));
    }

    let prompt = if hint.is_empty() {
        "Ekstrak daftar belanja dari foto nota pasar ini sebagai intent purchase."
    } else {
        hint.as_str()
    };

    let catalog = load_grounded_catalog(pool).await?;
    let mut decision = analyze_with_gemini_or_fallback(
        &state.http,
        Some(pool),
        state.config.gemini_api_key.as_deref(),
        &state.config.gemini_model,
        prompt,
        inline_media,
        &[],
        &catalog,
    )
    .await;

    if decision.intent == "unknown" && !hint.is_empty() {
        decision.intent = "purchase".to_string();
    }

    let res = process_ai_decision(
        &state,
        pool,
        &hint,
        decision,
        payload.auto_execute.unwrap_or(false),
    )
    .await?;

    Ok(Json(res))
}

/// Contextual Copilot Chat grounded in live store database.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/copilot",
    tag = "AI",
    request_body = CopilotPayload,
    responses(
        (status = 200, description = "Copilot reply & optional HITL proposal", body = AiCommandResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse)
    )
)]
pub async fn ai_copilot(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CopilotPayload>,
) -> Result<Json<AiCommandResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let msg = payload.message.trim().to_string();
    if msg.is_empty() {
        return Err(AppError::BadRequest("Pesan tidak boleh kosong".to_string()));
    }

    let catalog = load_grounded_catalog(pool).await?;
    let decision = analyze_with_gemini_or_fallback(
        &state.http,
        Some(pool),
        state.config.gemini_api_key.as_deref(),
        &state.config.gemini_model,
        &msg,
        None,
        &payload.history,
        &catalog,
    )
    .await;

    let res = process_ai_decision(
        &state,
        pool,
        &msg,
        decision,
        payload.auto_execute.unwrap_or(false),
    )
    .await?;

    Ok(Json(res))
}

/// List AI agent action proposals (pending / accepted / rejected).
#[utoipa::path(
    get,
    path = "/api/v1/pawon/ai/proposals",
    tag = "AI",
    params(ProposalListQuery),
    responses(
        (status = 200, description = "AI action proposals", body = AiProposalListResponse)
    )
)]
pub async fn list_ai_proposals(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ProposalListQuery>,
) -> Result<Json<AiProposalListResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);

    let status = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(str::to_lowercase);

    let total: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM ai_action_proposals WHERE ($1::TEXT IS NULL OR status = $1)",
    )
    .bind(&status)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
               payload_json, status, executed_entity_id, created_at, resolved_at
        FROM ai_action_proposals
        WHERE ($1::TEXT IS NULL OR status = $1)
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(&status)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows.iter().map(map_proposal_row).collect();
    Ok(Json(AiProposalListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Agree & execute a pending AI action proposal atomically.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/proposals/{id}/accept",
    tag = "AI",
    params(("id" = Uuid, Path, description = "AI Proposal ID")),
    responses(
        (status = 200, description = "Proposal accepted & executed", body = AiProposalActionResponse),
        (status = 404, description = "Proposal not found", body = ErrorResponse),
        (status = 409, description = "Proposal already resolved", body = ErrorResponse)
    )
)]
pub async fn accept_ai_proposal(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<AiProposalActionResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let row = sqlx::query(
        r#"
        SELECT id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
               payload_json, status, executed_entity_id, created_at, resolved_at
        FROM ai_action_proposals
        WHERE id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Proposal AI tidak ditemukan".to_string()))?;

    let proposal = map_proposal_row(&row);
    if proposal.status != "pending" {
        return Err(AppError::Conflict(format!(
            "Proposal sudah berstatus '{}'",
            proposal.status
        )));
    }

    let decision: StructuredAiDecision = serde_json::from_value(proposal.payload_json.clone())
        .map_err(|e| AppError::Internal(format!("Invalid proposal payload: {e}")))?;

    let entity_id = execute_decision_in_db(&state, pool, &decision).await?;

    let updated = sqlx::query(
        r#"
        UPDATE ai_action_proposals
        SET status = 'accepted', executed_entity_id = $1, resolved_at = NOW()
        WHERE id = $2 AND status = 'pending'
        RETURNING id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
                  payload_json, status, executed_entity_id, created_at, resolved_at
        "#,
    )
    .bind(entity_id)
    .bind(id)
    .fetch_one(pool)
    .await?;

    let data = map_proposal_row(&updated);
    Ok(Json(AiProposalActionResponse {
        success: true,
        message: "Aksi AI disetujui dan berhasil dijalankan".to_string(),
        data,
    }))
}

/// Reject / cancel a pending AI action proposal without modifying store data.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/proposals/{id}/reject",
    tag = "AI",
    params(("id" = Uuid, Path, description = "AI Proposal ID")),
    responses(
        (status = 200, description = "Proposal rejected", body = AiProposalActionResponse),
        (status = 404, description = "Proposal not found", body = ErrorResponse),
        (status = 409, description = "Proposal already resolved", body = ErrorResponse)
    )
)]
pub async fn reject_ai_proposal(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<AiProposalActionResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let current_status: Option<String> =
        sqlx::query_scalar("SELECT status FROM ai_action_proposals WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;

    let status = current_status
        .ok_or_else(|| AppError::NotFound("Proposal AI tidak ditemukan".to_string()))?;
    if status != "pending" {
        return Err(AppError::Conflict(format!(
            "Proposal sudah berstatus '{status}'"
        )));
    }

    let updated = sqlx::query(
        r#"
        UPDATE ai_action_proposals
        SET status = 'rejected', resolved_at = NOW()
        WHERE id = $1
        RETURNING id, intent, parser_mode, confidence, transcript, summary, assistant_reply,
                  payload_json, status, executed_entity_id, created_at, resolved_at
        "#,
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    let data = map_proposal_row(&updated);
    Ok(Json(AiProposalActionResponse {
        success: true,
        message: "Aksi AI dibatalkan".to_string(),
        data,
    }))
}

/// Compute smart business insights (0-100 score, best margin, margin alerts, restock cost).
#[utoipa::path(
    get,
    path = "/api/v1/pawon/ai/insights",
    tag = "AI",
    responses(
        (status = 200, description = "AI smart insights", body = AiInsightsResponse)
    )
)]
pub async fn ai_insights(
    State(state): State<AppState>,
) -> Result<Json<AiInsightsResponse>, AppError> {
    let pool = require_db(&state)?;

    let target_margin: f64 =
        sqlx::query_scalar("SELECT target_margin_pct FROM store_profiles LIMIT 1")
            .fetch_optional(pool)
            .await?
            .unwrap_or(35.0);

    let low_rows = sqlx::query(
        r#"
        SELECT name, unit, current_stock, min_threshold, last_unit_price
        FROM ingredients
        WHERE deleted_at IS NULL AND current_stock <= min_threshold
        ORDER BY name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut low_stock_alerts = Vec::new();
    let mut estimated_restock_cost: i64 = 0;
    for r in low_rows {
        let name: String = r.get("name");
        let unit: String = r.get("unit");
        let cur: f64 = r.get("current_stock");
        let min_t: f64 = r.get("min_threshold");
        let price: i64 = r.get("last_unit_price");
        let restock_qty = (min_t * 2.0 - cur).max(min_t);
        estimated_restock_cost += (restock_qty * price as f64).round() as i64;
        low_stock_alerts.push(format!("{name}: sisa {cur} {unit} (min {min_t} {unit})"));
    }

    let prod_rows = sqlx::query(
        r#"
        SELECT p.name, p.selling_price,
               COALESCE(SUM(r.qty_per_unit * i.last_unit_price), 0)::BIGINT AS hpp
        FROM products p
        LEFT JOIN product_recipes r ON r.product_id = p.id
        LEFT JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
        WHERE p.deleted_at IS NULL
        GROUP BY p.id, p.name, p.selling_price
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut best_margin_product: Option<String> = None;
    let mut best_margin_val = f64::MIN;
    let mut low_margin_alerts = Vec::new();

    for r in prod_rows {
        let name: String = r.get("name");
        let selling: i64 = r.get("selling_price");
        let hpp: i64 = r.get("hpp");
        if selling > 0 {
            let margin_pct = ((selling - hpp) as f64 / selling as f64) * 100.0;
            if margin_pct > best_margin_val {
                best_margin_val = margin_pct;
                best_margin_product = Some(format!("{name} ({margin_pct:.1}%)"));
            }
            if margin_pct < target_margin {
                low_margin_alerts.push(format!(
                    "{name}: margin {margin_pct:.1}% di bawah target {target_margin:.0}%"
                ));
            }
        }
    }

    let penalty = (low_stock_alerts.len() as i64 * 7) + (low_margin_alerts.len() as i64 * 10);
    let business_score = (100 - penalty).clamp(40, 100);
    let recommendation = if !low_margin_alerts.is_empty() {
        format!(
            "Prioritaskan cek harga jual menu margin tipis ({}) dan siapkan modal kulakan Rp{}.",
            low_margin_alerts[0], estimated_restock_cost
        )
    } else if !low_stock_alerts.is_empty() {
        format!(
            "Margin menu sehat; segera belanja {} bahan menipis (est. Rp{}).",
            low_stock_alerts.len(),
            estimated_restock_cost
        )
    } else {
        "Stok dan margin warung dalam kondisi sangat sehat!".to_string()
    };

    // Keep Value import used cleanly for future extensibility
    let _ = json!({ "score": business_score }) as Value;

    Ok(Json(AiInsightsResponse {
        success: true,
        data: AiInsightsDto {
            business_score,
            best_margin_product,
            low_margin_alerts,
            low_stock_alerts,
            estimated_restock_cost,
            recommendation,
        },
    }))
}

/// Smart POS cart upsell suggestions grounded in Menu Engineering margin, co-occurrence, and customer note.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/pos-suggest",
    tag = "AI",
    request_body = PosSuggestPayload,
    responses(
        (status = 200, description = "POS smart upsell suggestions", body = PosSuggestResponse)
    )
)]
pub async fn ai_pos_suggest(
    State(state): State<AppState>,
    Json(payload): Json<PosSuggestPayload>,
) -> Result<Json<PosSuggestResponse>, AppError> {
    let pool = require_db(&state)?;
    let limit = payload.limit.unwrap_or(3).clamp(1, 5) as usize;

    // 1. Load all active products with HPP, category, and total sales volume
    let prod_rows = sqlx::query(
        r#"
        WITH prod_hpp AS (
            SELECT p.id,
                   p.name,
                   p.selling_price,
                   p.category_id,
                   c.name AS category_name,
                   COALESCE(ROUND(SUM(r.qty_per_unit * i.last_unit_price)), 0)::BIGINT AS hpp
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
            LEFT JOIN product_recipes r ON r.product_id = p.id
            LEFT JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
            WHERE p.deleted_at IS NULL
            GROUP BY p.id, p.name, p.selling_price, p.category_id, c.name
        ),
        prod_vol AS (
            SELECT si.product_id,
                   COALESCE(SUM(si.qty), 0)::DOUBLE PRECISION AS total_sold
            FROM sale_items si
            INNER JOIN sales s ON s.id = si.sale_id AND s.deleted_at IS NULL
            GROUP BY si.product_id
        )
        SELECT ph.id,
               ph.name,
               ph.selling_price,
               ph.category_name,
               ph.hpp,
               COALESCE(pv.total_sold, 0)::DOUBLE PRECISION AS total_sold
        FROM prod_hpp ph
        LEFT JOIN prod_vol pv ON pv.product_id = ph.id
        ORDER BY ph.name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    struct CandidateProd {
        id: Uuid,
        name: String,
        selling_price: i64,
        category_name: Option<String>,
        hpp: i64,
        margin_pct: f64,
        total_sold: f64,
    }

    let all_products: Vec<CandidateProd> = prod_rows
        .into_iter()
        .map(|r| {
            let selling_price: i64 = r.get("selling_price");
            let hpp: i64 = r.get("hpp");
            let margin_pct = if selling_price > 0 {
                (((selling_price - hpp) as f64 / selling_price as f64) * 10000.0).round() / 100.0
            } else {
                0.0
            };
            CandidateProd {
                id: r.get("id"),
                name: r.get("name"),
                selling_price,
                category_name: r.get("category_name"),
                hpp,
                margin_pct,
                total_sold: r.get("total_sold"),
            }
        })
        .collect();

    // 2. Resolve cart product IDs & categories currently in cart
    let mut cart_ids: Vec<Uuid> = Vec::new();
    let mut cart_categories: Vec<String> = Vec::new();

    for item in &payload.cart_items {
        if let Some(pid) = item.product_id {
            if !cart_ids.contains(&pid) {
                cart_ids.push(pid);
            }
            if let Some(prod) = all_products.iter().find(|p| p.id == pid)
                && let Some(cat) = &prod.category_name
            {
                cart_categories.push(cat.to_lowercase());
            }
        } else if let Some(name) = &item.product_name {
            let needle = name.trim().to_lowercase();
            if !needle.is_empty()
                && let Some(prod) = all_products
                    .iter()
                    .find(|p| p.name.to_lowercase().contains(&needle))
            {
                if !cart_ids.contains(&prod.id) {
                    cart_ids.push(prod.id);
                }
                if let Some(cat) = &prod.category_name {
                    cart_categories.push(cat.to_lowercase());
                }
            }
        }
    }

    // 3. Historical co-occurrence count in past sales
    let mut co_map: std::collections::HashMap<Uuid, i64> = std::collections::HashMap::new();
    if !cart_ids.is_empty() {
        let co_rows = sqlx::query(
            r#"
            SELECT si2.product_id, COUNT(DISTINCT si2.sale_id)::BIGINT AS co_count
            FROM sale_items si1
            INNER JOIN sale_items si2 ON si2.sale_id = si1.sale_id
            INNER JOIN sales s ON s.id = si1.sale_id AND s.deleted_at IS NULL
            WHERE si1.product_id = ANY($1)
              AND si2.product_id <> ALL($1)
            GROUP BY si2.product_id
            "#,
        )
        .bind(&cart_ids)
        .fetch_all(pool)
        .await?;

        for r in co_rows {
            let pid: Uuid = r.get("product_id");
            let cnt: i64 = r.get("co_count");
            co_map.insert(pid, cnt);
        }
    }

    let note_lower = payload
        .customer_note
        .as_deref()
        .unwrap_or("")
        .to_lowercase();

    // 4. Score candidates outside the cart
    let mut scored: Vec<(f64, i64, &CandidateProd, String, String, String)> = all_products
        .iter()
        .filter(|p| !cart_ids.contains(&p.id))
        .map(|p| {
            let co_count = *co_map.get(&p.id).unwrap_or(&0);
            let is_complementary = p
                .category_name
                .as_ref()
                .map(|c| !cart_categories.is_empty() && !cart_categories.contains(&c.to_lowercase()))
                .unwrap_or(false);
            let note_match = !note_lower.is_empty()
                && (p.name.to_lowercase().contains(&note_lower)
                    || p.category_name
                        .as_ref()
                        .map(|c| note_lower.contains(&c.to_lowercase()))
                        .unwrap_or(false)
                    || (note_lower.contains("oleh") && p.margin_pct >= 35.0));

            let score = (co_count as f64 * 25.0)
                + (p.margin_pct * 0.8)
                + (p.total_sold * 1.5)
                + if is_complementary { 15.0 } else { 0.0 }
                + if note_match { 20.0 } else { 0.0 };

            let (bundle_tag, reason) = if co_count > 0 {
                (
                    "SERING DIBELI BARENG".to_string(),
                    format!(
                        "Sering dibeli bersamaan ({co_count}x transaksi) dengan margin sehat {:.1}%.",
                        p.margin_pct
                    ),
                )
            } else if is_complementary {
                (
                    "PELENGKAP PAKET".to_string(),
                    format!(
                        "Kategori pelengkap ({}) dengan margin {:.1}% untuk menaikkan nilai struk.",
                        p.category_name.as_deref().unwrap_or("Spesial"),
                        p.margin_pct
                    ),
                )
            } else if p.margin_pct >= 35.0 {
                (
                    "MARGIN TINGGI".to_string(),
                    format!(
                        "Produk unggulan dengan margin {:.1}% (profit Rp{}/unit).",
                        p.margin_pct,
                        p.selling_price - p.hpp
                    ),
                )
            } else {
                (
                    "FAVORIT PELANGGAN".to_string(),
                    format!(
                        "Sudah terjual {:.0} unit dengan harga terjangkau Rp{}.",
                        p.total_sold, p.selling_price
                    ),
                )
            };

            let pitch_script = format!(
                "\"Monggo sekalian {}, cuma tambah Rp{}, pas buat pelengkap oleh-oleh!\"",
                p.name, p.selling_price
            );

            (score, co_count, p, bundle_tag, reason, pitch_script)
        })
        .collect();

    scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));

    let suggestions: Vec<PosSuggestionItem> = scored
        .into_iter()
        .take(limit)
        .map(|(score, co_count, p, bundle_tag, reason, pitch_script)| {
            let confidence = ((0.65 + (score / 150.0).min(0.33)) * 100.0).round() / 100.0;
            PosSuggestionItem {
                product_id: p.id,
                product_name: p.name.clone(),
                category_name: p.category_name.clone(),
                selling_price: p.selling_price,
                hpp: p.hpp,
                margin_pct: p.margin_pct,
                co_occurrence_count: co_count,
                bundle_tag,
                reason,
                pitch_script,
                confidence,
            }
        })
        .collect();

    let strategy_summary = if suggestions.is_empty() {
        "Semua produk aktif sudah ada di keranjang kasir.".to_string()
    } else if cart_ids.is_empty() {
        format!(
            "Rekomendasi {} produk margin tinggi & favorit untuk ditawarkan ke pelanggan.",
            suggestions.len()
        )
    } else {
        format!(
            "Ditemukan {} rekomendasi upsell berbasis riwayat keranjang & Menu Engineering.",
            suggestions.len()
        )
    };

    Ok(Json(PosSuggestResponse {
        success: true,
        parser_mode: "menu_engineering_cooccurrence".to_string(),
        strategy_summary,
        suggestions,
    }))
}

/// Record thumbs-up / thumbs-down feedback and user correction note for AI replies.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ai/feedback",
    tag = "AI",
    request_body = AiFeedbackPayload,
    responses(
        (status = 200, description = "AI feedback saved", body = AiFeedbackResponse),
        (status = 400, description = "Invalid rating or empty fields", body = ErrorResponse)
    )
)]
pub async fn submit_ai_feedback(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<AiFeedbackPayload>,
) -> Result<Json<AiFeedbackResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let rating = payload.rating.trim().to_lowercase();
    if rating != "up" && rating != "down" {
        return Err(AppError::BadRequest(
            "rating harus bernilai 'up' atau 'down'".to_string(),
        ));
    }

    let user_message = payload.user_message.trim().to_string();
    let ai_reply = payload.ai_reply.trim().to_string();
    if user_message.is_empty() || ai_reply.is_empty() {
        return Err(AppError::BadRequest(
            "userMessage dan aiReply wajib diisi".to_string(),
        ));
    }

    let correction_note = payload
        .correction_note
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let row = sqlx::query(
        r#"
        INSERT INTO ai_feedback (proposal_id, user_message, ai_reply, rating, correction_note)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, proposal_id, user_message, ai_reply, rating, correction_note, created_at
        "#,
    )
    .bind(payload.proposal_id)
    .bind(&user_message)
    .bind(&ai_reply)
    .bind(&rating)
    .bind(&correction_note)
    .fetch_one(pool)
    .await?;

    let data = AiFeedbackDto {
        id: row.get("id"),
        proposal_id: row.get("proposal_id"),
        user_message: row.get("user_message"),
        ai_reply: row.get("ai_reply"),
        rating: row.get("rating"),
        correction_note: row.get("correction_note"),
        created_at: row.get("created_at"),
    };

    Ok(Json(AiFeedbackResponse {
        success: true,
        message: if rating == "up" {
            "Terima kasih! Masukan positif tercatat untuk PawonAI.".to_string()
        } else {
            "Koreksi dicatat untuk penyempurnaan Knowledge Base PawonAI.".to_string()
        },
        data,
    }))
}
