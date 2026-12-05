use axum::{
    Json,
    extract::{Query, State},
    http::HeaderMap,
};
use chrono::{FixedOffset, Timelike, Utc};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    error::{AppError, ErrorResponse},
    models::{
        ai_realtime::RealtimeEvent,
        auth_store::{
            ActivityLogDto, ActivityLogQuery, ActivityLogsPageResponse, AdminVerifyPinRequest,
            AdminVerifyPinResponse, DemoClockDto, DemoClockResponse, StoreProfileDto,
            StoreProfileResponse, UpdateDemoClockRequest, UpdateStoreProfileRequest,
        },
        calc_total_pages, clamp_pagination, sanitize_search_pattern,
    },
    routes::auth::authenticate_user,
    state::AppState,
};

const STORE_SINGLETON_ID: &str = "00000000-0000-0000-0000-000000000001";

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

pub async fn record_activity_log(
    pool: &PgPool,
    activity_type: &str,
    action_label: &str,
    title: &str,
    description: &str,
    amount_idr: i64,
) -> Result<(), AppError> {
    sqlx::query(
        r#"
        INSERT INTO activity_logs (activity_type, action_label, title, description, amount_idr)
        VALUES ($1, $2, $3, $4, $5)
        "#,
    )
    .bind(activity_type)
    .bind(action_label)
    .bind(title)
    .bind(description)
    .bind(amount_idr)
    .execute(pool)
    .await?;

    Ok(())
}

pub fn parse_hhmm(raw: &str) -> Result<(u32, u32, String), AppError> {
    let trimmed = raw.trim();
    let (h_str, m_str) = trimmed.split_once(':').ok_or_else(|| {
        AppError::BadRequest("Format jam harus HH:MM (contoh: 05:30)".to_string())
    })?;

    let hour: u32 = h_str
        .parse()
        .map_err(|_| AppError::BadRequest("Jam tidak valid".to_string()))?;
    let minute: u32 = m_str
        .parse()
        .map_err(|_| AppError::BadRequest("Menit tidak valid".to_string()))?;

    if hour > 23 || minute > 59 {
        return Err(AppError::BadRequest(
            "Jam harus antara 00:00 sampai 23:59".to_string(),
        ));
    }

    Ok((hour, minute, format!("{hour:02}:{minute:02}")))
}

pub fn classify_wib_period(hour: u32) -> (&'static str, &'static str) {
    match hour {
        4..=10 => ("pagi", "Halo Pagi"),
        11..=14 => ("siang", "Halo Siang"),
        15..=18 => ("sore", "Halo Sore"),
        _ => ("malam", "Halo Malam"),
    }
}

pub fn build_demo_clock_dto(override_hhmm: Option<String>) -> DemoClockDto {
    if let Some(ref hhmm) = override_hhmm
        && let Ok((hour, _, normalized)) = parse_hhmm(hhmm)
    {
        let (period, greeting) = classify_wib_period(hour);
        return DemoClockDto {
            demo_time_override: Some(normalized.clone()),
            effective_time_wib: normalized,
            period: period.to_string(),
            greeting: greeting.to_string(),
            is_simulated: true,
        };
    }

    let wib_offset = FixedOffset::east_opt(7 * 3600).expect("valid +07:00 offset");
    let now_wib = Utc::now().with_timezone(&wib_offset);
    let hour = now_wib.hour();
    let (period, greeting) = classify_wib_period(hour);

    DemoClockDto {
        demo_time_override: None,
        effective_time_wib: format!("{:02}:{:02}", hour, now_wib.minute()),
        period: period.to_string(),
        greeting: greeting.to_string(),
        is_simulated: false,
    }
}

/// Get store profile and current demo clock override.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/store-profile",
    tag = "Store",
    responses(
        (status = 200, description = "Store profile", body = StoreProfileResponse),
        (status = 404, description = "Store profile not found", body = ErrorResponse)
    )
)]
pub async fn get_store_profile(
    State(state): State<AppState>,
) -> Result<Json<StoreProfileResponse>, AppError> {
    let pool = require_db(&state)?;
    let id = Uuid::parse_str(STORE_SINGLETON_ID).expect("valid UUID");

    let row = sqlx::query(
        r#"
        SELECT id, store_name, owner_name, phone, address, target_margin_pct, demo_time_override, updated_at
        FROM store_profiles
        WHERE id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Profil toko belum tersedia".to_string()))?;

    Ok(Json(StoreProfileResponse {
        success: true,
        data: StoreProfileDto {
            id: row.get("id"),
            store_name: row.get("store_name"),
            owner_name: row.get("owner_name"),
            phone: row.get("phone"),
            address: row.get("address"),
            target_margin_pct: row.get("target_margin_pct"),
            demo_time_override: row.get("demo_time_override"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Update store profile (name, owner, phone, address, target margin).
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/store-profile",
    tag = "Store",
    request_body = UpdateStoreProfileRequest,
    responses(
        (status = 200, description = "Store profile updated", body = StoreProfileResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn update_store_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<UpdateStoreProfileRequest>,
) -> Result<Json<StoreProfileResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let id = Uuid::parse_str(STORE_SINGLETON_ID).expect("valid UUID");

    if let Some(margin) = payload.target_margin_pct
        && (!(0.0..=100.0).contains(&margin) || margin.is_nan())
    {
        return Err(AppError::BadRequest(
            "targetMarginPct harus antara 0 dan 100".to_string(),
        ));
    }

    let existing = sqlx::query(
        "SELECT store_name, owner_name, phone, address, target_margin_pct FROM store_profiles WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Profil toko belum tersedia".to_string()))?;

    let store_name = payload
        .store_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.get("store_name"))
        .to_string();
    let owner_name = payload
        .owner_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.get("owner_name"))
        .to_string();
    let phone = payload
        .phone
        .as_deref()
        .map(str::trim)
        .unwrap_or_else(|| existing.get("phone"))
        .to_string();
    let address = payload
        .address
        .as_deref()
        .map(str::trim)
        .unwrap_or_else(|| existing.get("address"))
        .to_string();
    let target_margin_pct = payload
        .target_margin_pct
        .unwrap_or_else(|| existing.get("target_margin_pct"));

    let updated = sqlx::query(
        r#"
        UPDATE store_profiles
        SET store_name = $1,
            owner_name = $2,
            phone = $3,
            address = $4,
            target_margin_pct = $5,
            updated_at = NOW()
        WHERE id = $6
        RETURNING id, store_name, owner_name, phone, address, target_margin_pct, demo_time_override, updated_at
        "#,
    )
    .bind(&store_name)
    .bind(&owner_name)
    .bind(&phone)
    .bind(&address)
    .bind(target_margin_pct)
    .bind(id)
    .fetch_one(pool)
    .await?;

    record_activity_log(
        pool,
        "sistem",
        "Edit",
        "Update Profil Toko",
        &format!("Profil toko {store_name} diperbarui (target margin {target_margin_pct:.0}%)"),
        0,
    )
    .await?;

    Ok(Json(StoreProfileResponse {
        success: true,
        data: StoreProfileDto {
            id: updated.get("id"),
            store_name: updated.get("store_name"),
            owner_name: updated.get("owner_name"),
            phone: updated.get("phone"),
            address: updated.get("address"),
            target_margin_pct: updated.get("target_margin_pct"),
            demo_time_override: updated.get("demo_time_override"),
            updated_at: updated.get("updated_at"),
        },
    }))
}

/// Get active demo clock state (simulated HH:MM or real-time Live WIB).
#[utoipa::path(
    get,
    path = "/api/v1/pawon/demo-clock",
    tag = "Demo Clock",
    responses(
        (status = 200, description = "Current demo clock state", body = DemoClockResponse)
    )
)]
pub async fn get_demo_clock(
    State(state): State<AppState>,
) -> Result<Json<DemoClockResponse>, AppError> {
    let pool = require_db(&state)?;
    let id = Uuid::parse_str(STORE_SINGLETON_ID).expect("valid UUID");

    let override_val: Option<String> =
        sqlx::query_scalar("SELECT demo_time_override FROM store_profiles WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?
            .flatten();

    Ok(Json(DemoClockResponse {
        success: true,
        data: build_demo_clock_dto(override_val),
    }))
}

/// Set or reset the demo time override ("05:30", "12:30", "18:00", "20:30", or null for Live WIB).
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/demo-clock",
    tag = "Demo Clock",
    request_body = UpdateDemoClockRequest,
    responses(
        (status = 200, description = "Demo clock updated", body = DemoClockResponse),
        (status = 400, description = "Invalid HH:MM format", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn update_demo_clock(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<UpdateDemoClockRequest>,
) -> Result<Json<DemoClockResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let id = Uuid::parse_str(STORE_SINGLETON_ID).expect("valid UUID");

    let normalized = match payload.demo_time_override.as_deref().map(str::trim) {
        Some(raw) if !raw.is_empty() => {
            let (_, _, formatted) = parse_hhmm(raw)?;
            Some(formatted)
        }
        _ => None,
    };

    sqlx::query(
        "UPDATE store_profiles SET demo_time_override = $1, updated_at = NOW() WHERE id = $2",
    )
    .bind(&normalized)
    .bind(id)
    .execute(pool)
    .await?;

    let dto = build_demo_clock_dto(normalized.clone());
    let log_desc = match &normalized {
        Some(hhmm) => format!("Simulasi jam demo diset ke {hhmm} WIB ({})", dto.greeting),
        None => "Simulasi jam demo direset ke waktu Live WIB".to_string(),
    };

    record_activity_log(pool, "sistem", "Audit", "Simulasi Jam Demo", &log_desc, 0).await?;

    if let Some(ref hhmm) = normalized {
        let _ =
            crate::routes::notifications::evaluate_due_reminders_for_hhmm(&state, pool, hhmm, true)
                .await;
    }

    state.publish_realtime(RealtimeEvent {
        event_type: "demo_clock".to_string(),
        domain: "demo-clock".to_string(),
        message: log_desc,
        invalidate_keys: vec![
            "demo-clock".to_string(),
            "store-profile".to_string(),
            "dashboard-summary".to_string(),
            "activity-logs".to_string(),
        ],
        timestamp: Utc::now(),
    });

    Ok(Json(DemoClockResponse {
        success: true,
        data: dto,
    }))
}

/// Verify Admin PIN configured via ADMIN_PIN environment variable.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/admin/verify-pin",
    tag = "Demo Clock",
    request_body = AdminVerifyPinRequest,
    responses(
        (status = 200, description = "Admin PIN verified", body = AdminVerifyPinResponse),
        (status = 401, description = "Invalid Admin PIN", body = ErrorResponse),
        (status = 500, description = "ADMIN_PIN not configured", body = ErrorResponse)
    )
)]
pub async fn verify_admin_pin(
    State(state): State<AppState>,
    Json(payload): Json<AdminVerifyPinRequest>,
) -> Result<Json<AdminVerifyPinResponse>, AppError> {
    let expected = state
        .config
        .admin_pin
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            AppError::Internal("ADMIN_PIN belum dikonfigurasi pada server".to_string())
        })?;

    if payload.pin.trim() != expected {
        return Err(AppError::Unauthorized("PIN Admin tidak valid".to_string()));
    }

    Ok(Json(AdminVerifyPinResponse {
        success: true,
        verified: true,
        message: "Akses Portal Admin dibuka".to_string(),
    }))
}

/// List paginated activity logs with optional type and search filters.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/activity-logs",
    tag = "Activity Logs",
    params(ActivityLogQuery),
    responses(
        (status = 200, description = "Paginated activity logs", body = ActivityLogsPageResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn list_activity_logs(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ActivityLogQuery>,
) -> Result<Json<ActivityLogsPageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let (page, limit, offset) = clamp_pagination(query.page, query.limit);

    let activity_type = query
        .activity_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(str::to_lowercase);

    let search_pattern = sanitize_search_pattern(query.search.as_deref());

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM activity_logs
        WHERE ($1::TEXT IS NULL OR activity_type = $1)
          AND ($2::TEXT IS NULL OR title ILIKE $2 ESCAPE '\' OR description ILIKE $2 ESCAPE '\')
        "#,
    )
    .bind(&activity_type)
    .bind(&search_pattern)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT id, activity_type, action_label, title, description, amount_idr, created_at
        FROM activity_logs
        WHERE ($1::TEXT IS NULL OR activity_type = $1)
          AND ($2::TEXT IS NULL OR title ILIKE $2 ESCAPE '\' OR description ILIKE $2 ESCAPE '\')
        ORDER BY created_at DESC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(&activity_type)
    .bind(&search_pattern)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|row| ActivityLogDto {
            id: row.get("id"),
            activity_type: row.get("activity_type"),
            action_label: row.get("action_label"),
            title: row.get("title"),
            description: row.get("description"),
            amount_idr: row.get("amount_idr"),
            created_at: row.get("created_at"),
        })
        .collect();

    Ok(Json(ActivityLogsPageResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}
