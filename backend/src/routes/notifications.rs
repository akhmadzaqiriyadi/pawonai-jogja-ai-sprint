use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use chrono::{FixedOffset, Utc};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    error::{AppError, ErrorResponse},
    models::{
        ai_realtime::{
            CreateNotificationPayload, CreateReminderPayload, NotificationDto,
            NotificationListQuery, NotificationListResponse, NotificationResponse, RealtimeEvent,
            ReminderDto, ReminderListResponse, ReminderResponse, SubscribePushRequest,
            SubscribePushResponse, UpdateReminderPayload, VapidPublicKeyResponse,
        },
        auth_store::MessageResponse,
        calc_total_pages, clamp_pagination,
    },
    routes::{
        auth::authenticate_user,
        store::{parse_hhmm, record_activity_log},
    },
    state::AppState,
};

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

pub async fn insert_and_broadcast_notification(
    state: &AppState,
    pool: &PgPool,
    notif_type: &str,
    title: &str,
    message: &str,
) -> Result<NotificationDto, AppError> {
    let row = sqlx::query(
        r#"
        INSERT INTO pawon_notifications (notif_type, title, message)
        VALUES ($1, $2, $3)
        RETURNING id, notif_type, title, message, is_read, created_at
        "#,
    )
    .bind(notif_type)
    .bind(title)
    .bind(message)
    .fetch_one(pool)
    .await?;

    let dto = NotificationDto {
        id: row.get("id"),
        notif_type: row.get("notif_type"),
        title: row.get("title"),
        message: row.get("message"),
        is_read: row.get("is_read"),
        created_at: row.get("created_at"),
    };

    state.publish_realtime(RealtimeEvent {
        event_type: "notification".to_string(),
        domain: notif_type.to_string(),
        message: format!("{title}: {message}"),
        invalidate_keys: vec!["notifications".to_string()],
        timestamp: Utc::now(),
    });

    spawn_web_push_dispatch(
        pool.clone(),
        state.http.clone(),
        title.to_string(),
        message.to_string(),
        Some(notif_type.to_string()),
    );

    Ok(dto)
}

/// Evaluates active reminders matching the given WIB HH:MM (used by 60s scheduler and Demo Clock).
pub async fn evaluate_due_reminders_for_hhmm(
    state: &AppState,
    pool: &PgPool,
    hhmm: &str,
    force_demo: bool,
) -> Result<usize, AppError> {
    let wib = FixedOffset::east_opt(7 * 3600).expect("valid +07:00 offset");
    let today_wib = Utc::now().with_timezone(&wib).date_naive();

    let rows = if force_demo {
        sqlx::query(
            r#"
            SELECT id, title, reminder_type
            FROM pawon_reminders
            WHERE is_active = TRUE AND schedule_hhmm = $1
            "#,
        )
        .bind(hhmm)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query(
            r#"
            SELECT id, title, reminder_type
            FROM pawon_reminders
            WHERE is_active = TRUE
              AND schedule_hhmm = $1
              AND (last_triggered_date IS NULL OR last_triggered_date < $2)
            "#,
        )
        .bind(hhmm)
        .bind(today_wib)
        .fetch_all(pool)
        .await?
    };

    let count = rows.len();
    for row in rows {
        let id: Uuid = row.get("id");
        let title: String = row.get("title");
        let reminder_type: String = row.get("reminder_type");

        let detail = build_reminder_contextual_message(pool, &reminder_type).await?;
        insert_and_broadcast_notification(state, pool, "reminder", &title, &detail).await?;

        if !force_demo {
            sqlx::query("UPDATE pawon_reminders SET last_triggered_date = $1, updated_at = NOW() WHERE id = $2")
                .bind(today_wib)
                .bind(id)
                .execute(pool)
                .await?;
        }
    }

    Ok(count)
}

async fn build_reminder_contextual_message(
    pool: &PgPool,
    reminder_type: &str,
) -> Result<String, AppError> {
    match reminder_type {
        "belanja" => {
            let low_count: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM ingredients WHERE deleted_at IS NULL AND current_stock <= min_threshold",
            )
            .fetch_one(pool)
            .await?;
            Ok(format!(
                "Saatnya cek daftar belanja pasar. Ada {low_count} bahan baku stok menipis."
            ))
        }
        "tutup_warung" => {
            let row = sqlx::query(
                "SELECT COALESCE(SUM(total_revenue), 0)::BIGINT AS rev, COALESCE(SUM(total_profit), 0)::BIGINT AS prof FROM sales WHERE deleted_at IS NULL",
            )
            .fetch_one(pool)
            .await?;
            let rev: i64 = row.get("rev");
            let prof: i64 = row.get("prof");
            Ok(format!(
                "Rekap tutup warung: total omzet Rp{rev}, estimasi profit Rp{prof}."
            ))
        }
        _ => Ok("Pengingat jadwal operasional PawonAI aktif.".to_string()),
    }
}

// ==================== NOTIFICATIONS ====================

/// List paginated notifications with unreadCount.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/notifications",
    tag = "Notifications",
    params(NotificationListQuery),
    responses(
        (status = 200, description = "Notification list", body = NotificationListResponse)
    )
)]
pub async fn list_notifications(
    State(state): State<AppState>,
    Query(query): Query<NotificationListQuery>,
) -> Result<Json<NotificationListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let unread_only = query.unread_only.unwrap_or(false);

    let unread_count: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM pawon_notifications WHERE is_read = FALSE")
            .fetch_one(pool)
            .await?;

    let total: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM pawon_notifications WHERE ($1 = FALSE OR is_read = FALSE)",
    )
    .bind(unread_only)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT id, notif_type, title, message, is_read, created_at
        FROM pawon_notifications
        WHERE ($1 = FALSE OR is_read = FALSE)
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(unread_only)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| NotificationDto {
            id: r.get("id"),
            notif_type: r.get("notif_type"),
            title: r.get("title"),
            message: r.get("message"),
            is_read: r.get("is_read"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok(Json(NotificationListResponse {
        success: true,
        items,
        unread_count,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Create a notification and broadcast via WebSocket.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/notifications",
    tag = "Notifications",
    request_body = CreateNotificationPayload,
    responses(
        (status = 200, description = "Notification created", body = NotificationResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_notification(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateNotificationPayload>,
) -> Result<Json<NotificationResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let title = payload.title.trim();
    let message = payload.message.trim();
    if title.is_empty() || message.is_empty() {
        return Err(AppError::BadRequest(
            "Judul dan pesan notifikasi wajib diisi".to_string(),
        ));
    }
    let notif_type = match payload.notif_type.as_deref() {
        Some("low_stock") => "low_stock",
        Some("low_margin") => "low_margin",
        Some("reminder") => "reminder",
        Some("order") => "order",
        Some("ai_action") => "ai_action",
        _ => "system",
    };

    let data = insert_and_broadcast_notification(&state, pool, notif_type, title, message).await?;
    Ok(Json(NotificationResponse {
        success: true,
        data,
    }))
}

/// Mark all notifications as read.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/notifications/read-all",
    tag = "Notifications",
    responses(
        (status = 200, description = "All marked as read", body = MessageResponse)
    )
)]
pub async fn mark_all_notifications_read(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    sqlx::query("UPDATE pawon_notifications SET is_read = TRUE WHERE is_read = FALSE")
        .execute(pool)
        .await?;
    Ok(Json(MessageResponse {
        success: true,
        message: "Semua notifikasi ditandai sudah dibaca".to_string(),
    }))
}

/// Toggle/mark a notification as read.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/notifications/{id}",
    tag = "Notifications",
    params(("id" = Uuid, Path, description = "Notification ID")),
    responses(
        (status = 200, description = "Notification updated", body = NotificationResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn mark_notification_read(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<NotificationResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let row = sqlx::query(
        r#"
        UPDATE pawon_notifications
        SET is_read = NOT is_read
        WHERE id = $1
        RETURNING id, notif_type, title, message, is_read, created_at
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Notifikasi tidak ditemukan".to_string()))?;

    Ok(Json(NotificationResponse {
        success: true,
        data: NotificationDto {
            id: row.get("id"),
            notif_type: row.get("notif_type"),
            title: row.get("title"),
            message: row.get("message"),
            is_read: row.get("is_read"),
            created_at: row.get("created_at"),
        },
    }))
}

/// Delete a notification.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/notifications/{id}",
    tag = "Notifications",
    params(("id" = Uuid, Path, description = "Notification ID")),
    responses(
        (status = 200, description = "Notification deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_notification(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let deleted: Option<Uuid> =
        sqlx::query_scalar("DELETE FROM pawon_notifications WHERE id = $1 RETURNING id")
            .bind(id)
            .fetch_optional(pool)
            .await?;
    if deleted.is_none() {
        return Err(AppError::NotFound("Notifikasi tidak ditemukan".to_string()));
    }
    Ok(Json(MessageResponse {
        success: true,
        message: "Notifikasi dihapus".to_string(),
    }))
}

// ==================== CRON REMINDERS ====================

/// List configured scheduled reminders.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/reminders",
    tag = "Reminders",
    responses(
        (status = 200, description = "Reminder list", body = ReminderListResponse)
    )
)]
pub async fn list_reminders(
    State(state): State<AppState>,
) -> Result<Json<ReminderListResponse>, AppError> {
    let pool = require_db(&state)?;
    let rows = sqlx::query(
        r#"
        SELECT id, title, schedule_hhmm, frequency, reminder_type, is_active, created_at, updated_at
        FROM pawon_reminders
        ORDER BY schedule_hhmm ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| ReminderDto {
            id: r.get("id"),
            title: r.get("title"),
            schedule_hhmm: r.get("schedule_hhmm"),
            frequency: r.get("frequency"),
            reminder_type: r.get("reminder_type"),
            is_active: r.get("is_active"),
            created_at: r.get("created_at"),
            updated_at: r.get("updated_at"),
        })
        .collect();

    Ok(Json(ReminderListResponse {
        success: true,
        items,
    }))
}

/// Create a new scheduled reminder.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/reminders",
    tag = "Reminders",
    request_body = CreateReminderPayload,
    responses(
        (status = 200, description = "Reminder created", body = ReminderResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse)
    )
)]
pub async fn create_reminder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateReminderPayload>,
) -> Result<Json<ReminderResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::BadRequest(
            "Judul pengingat wajib diisi".to_string(),
        ));
    }
    let (_, _, hhmm) = parse_hhmm(&payload.schedule_hhmm)?;
    let frequency = match payload.frequency.as_deref() {
        Some("mingguan") => "mingguan",
        Some("sekali") => "sekali",
        _ => "harian",
    };
    let reminder_type = match payload.reminder_type.as_deref() {
        Some("belanja") => "belanja",
        Some("evaluasi") => "evaluasi",
        Some("tutup_warung") => "tutup_warung",
        _ => "custom",
    };
    let is_active = payload.is_active.unwrap_or(true);

    let row = sqlx::query(
        r#"
        INSERT INTO pawon_reminders (title, schedule_hhmm, frequency, reminder_type, is_active)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, title, schedule_hhmm, frequency, reminder_type, is_active, created_at, updated_at
        "#,
    )
    .bind(&title)
    .bind(&hhmm)
    .bind(frequency)
    .bind(reminder_type)
    .bind(is_active)
    .fetch_one(pool)
    .await?;

    record_activity_log(
        pool,
        "sistem",
        "Tambah",
        "Tambah Jadwal Pengingat",
        &format!("{title} ({frequency} {hhmm} WIB)"),
        0,
    )
    .await?;

    Ok(Json(ReminderResponse {
        success: true,
        data: ReminderDto {
            id: row.get("id"),
            title: row.get("title"),
            schedule_hhmm: row.get("schedule_hhmm"),
            frequency: row.get("frequency"),
            reminder_type: row.get("reminder_type"),
            is_active: row.get("is_active"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Update an existing reminder.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/reminders/{id}",
    tag = "Reminders",
    params(("id" = Uuid, Path, description = "Reminder ID")),
    request_body = UpdateReminderPayload,
    responses(
        (status = 200, description = "Reminder updated", body = ReminderResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_reminder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateReminderPayload>,
) -> Result<Json<ReminderResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let existing = sqlx::query(
        "SELECT title, schedule_hhmm, frequency, reminder_type, is_active FROM pawon_reminders WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Pengingat tidak ditemukan".to_string()))?;

    let title = payload
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.get("title"))
        .to_string();
    let hhmm = match payload.schedule_hhmm.as_deref() {
        Some(raw) => parse_hhmm(raw)?.2,
        None => existing.get("schedule_hhmm"),
    };
    let frequency = payload
        .frequency
        .as_deref()
        .unwrap_or_else(|| existing.get("frequency"))
        .to_string();
    let reminder_type = payload
        .reminder_type
        .as_deref()
        .unwrap_or_else(|| existing.get("reminder_type"))
        .to_string();
    let is_active = payload
        .is_active
        .unwrap_or_else(|| existing.get("is_active"));

    let row = sqlx::query(
        r#"
        UPDATE pawon_reminders
        SET title = $1, schedule_hhmm = $2, frequency = $3, reminder_type = $4, is_active = $5, updated_at = NOW()
        WHERE id = $6
        RETURNING id, title, schedule_hhmm, frequency, reminder_type, is_active, created_at, updated_at
        "#,
    )
    .bind(&title)
    .bind(&hhmm)
    .bind(&frequency)
    .bind(&reminder_type)
    .bind(is_active)
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(Json(ReminderResponse {
        success: true,
        data: ReminderDto {
            id: row.get("id"),
            title: row.get("title"),
            schedule_hhmm: row.get("schedule_hhmm"),
            frequency: row.get("frequency"),
            reminder_type: row.get("reminder_type"),
            is_active: row.get("is_active"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Delete a reminder.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/reminders/{id}",
    tag = "Reminders",
    params(("id" = Uuid, Path, description = "Reminder ID")),
    responses(
        (status = 200, description = "Reminder deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_reminder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let deleted: Option<Uuid> =
        sqlx::query_scalar("DELETE FROM pawon_reminders WHERE id = $1 RETURNING id")
            .bind(id)
            .fetch_optional(pool)
            .await?;
    if deleted.is_none() {
        return Err(AppError::NotFound("Pengingat tidak ditemukan".to_string()));
    }
    Ok(Json(MessageResponse {
        success: true,
        message: "Pengingat dihapus".to_string(),
    }))
}

/// Manually trigger a reminder for live demo testing.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/reminders/{id}/trigger",
    tag = "Reminders",
    params(("id" = Uuid, Path, description = "Reminder ID")),
    responses(
        (status = 200, description = "Reminder triggered & notification pushed", body = NotificationResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn trigger_reminder(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<NotificationResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let row = sqlx::query("SELECT title, reminder_type FROM pawon_reminders WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Pengingat tidak ditemukan".to_string()))?;

    let title: String = row.get("title");
    let reminder_type: String = row.get("reminder_type");
    let detail = build_reminder_contextual_message(pool, &reminder_type).await?;
    let notif =
        insert_and_broadcast_notification(&state, pool, "reminder", &title, &detail).await?;

    Ok(Json(NotificationResponse {
        success: true,
        data: notif,
    }))
}

async fn get_or_init_vapid_keys(
    pool: &PgPool,
) -> Result<crate::webpush::VapidKeyMaterial, AppError> {
    if let (Ok(pub_k), Ok(priv_k)) = (
        std::env::var("VAPID_PUBLIC_KEY"),
        std::env::var("VAPID_PRIVATE_KEY"),
    ) && !pub_k.trim().is_empty()
        && !priv_k.trim().is_empty()
    {
        return Ok(crate::webpush::VapidKeyMaterial {
            public_key_b64url: pub_k.trim().to_string(),
            private_pkcs8_b64url: priv_k.trim().to_string(),
        });
    }

    if let Some((public_key, private_key_pkcs8)) = sqlx::query_as::<_, (String, String)>(
        "SELECT public_key, private_key_pkcs8 FROM pawon_vapid_keys WHERE id = 1",
    )
    .fetch_optional(pool)
    .await?
    {
        return Ok(crate::webpush::VapidKeyMaterial {
            public_key_b64url: public_key,
            private_pkcs8_b64url: private_key_pkcs8,
        });
    }

    let generated = crate::webpush::generate_vapid_keypair().map_err(AppError::Internal)?;
    sqlx::query(
        r#"
        INSERT INTO pawon_vapid_keys (id, public_key, private_key_pkcs8)
        VALUES (1, $1, $2)
        ON CONFLICT (id) DO NOTHING
        "#,
    )
    .bind(&generated.public_key_b64url)
    .bind(&generated.private_pkcs8_b64url)
    .execute(pool)
    .await?;

    let (public_key, private_key_pkcs8) = sqlx::query_as::<_, (String, String)>(
        "SELECT public_key, private_key_pkcs8 FROM pawon_vapid_keys WHERE id = 1",
    )
    .fetch_one(pool)
    .await?;

    Ok(crate::webpush::VapidKeyMaterial {
        public_key_b64url: public_key,
        private_pkcs8_b64url: private_key_pkcs8,
    })
}

pub fn spawn_web_push_dispatch(
    db: PgPool,
    http: reqwest::Client,
    title: String,
    message: String,
    tag: Option<String>,
) {
    tokio::spawn(async move {
        let Ok(subs) = sqlx::query_as::<_, (String, String, String)>(
            "SELECT endpoint, p256dh, auth FROM pawon_push_subscriptions",
        )
        .fetch_all(&db)
        .await
        else {
            return;
        };
        if subs.is_empty() {
            tracing::debug!("Web Push skipped: no subscribers");
            return;
        }
        tracing::info!(subscriber_count = subs.len(), title = %title, "Dispatching Web Push");
        let Ok(vapid) = get_or_init_vapid_keys(&db).await else {
            return;
        };

        let payload_bytes = serde_json::json!({
            "title": title,
            "message": message,
            "url": "/notifikasi",
            "tag": tag.unwrap_or_else(|| "pawonai-push".to_string()),
        })
        .to_string()
        .into_bytes();

        for (endpoint, p256dh, auth) in subs {
            let Ok(jwt) = crate::webpush::sign_vapid_jwt(
                &endpoint,
                "mailto:admin@pawonai.id",
                &vapid.private_pkcs8_b64url,
            ) else {
                continue;
            };
            let Ok(encrypted) =
                crate::webpush::encrypt_rfc8291_aes128gcm(&p256dh, &auth, &payload_bytes)
            else {
                continue;
            };

            match http
                .post(&endpoint)
                .header(
                    "Authorization",
                    format!("vapid t={jwt}, k={}", vapid.public_key_b64url),
                )
                .header("Content-Encoding", "aes128gcm")
                .header("Content-Type", "application/octet-stream")
                .header("TTL", "86400")
                .header("Urgency", "high")
                .body(encrypted)
                .send()
                .await
            {
                Ok(resp) => {
                    let status = resp.status();
                    if status.is_success() {
                        tracing::info!(%status, "Web Push dispatched");
                    } else {
                        let body = resp.text().await.unwrap_or_default();
                        tracing::warn!(%status, body = %body, "Web Push rejected by push service");
                        if matches!(status.as_u16(), 404 | 410) {
                            let _ = sqlx::query(
                                "DELETE FROM pawon_push_subscriptions WHERE endpoint = $1",
                            )
                            .bind(&endpoint)
                            .execute(&db)
                            .await;
                        }
                    }
                }
                Err(err) => {
                    tracing::warn!(error = %err, "Web Push HTTP request failed");
                }
            }
        }
    });
}

/// Get or auto-generate the server VAPID public key for Web Push subscription.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/push/vapid-public-key",
    tag = "Notifications",
    responses(
        (status = 200, description = "VAPID public key", body = VapidPublicKeyResponse)
    )
)]
pub async fn get_vapid_public_key(
    State(state): State<AppState>,
) -> Result<Json<VapidPublicKeyResponse>, AppError> {
    let pool = require_db(&state)?;
    let keys = get_or_init_vapid_keys(pool).await?;
    Ok(Json(VapidPublicKeyResponse {
        success: true,
        public_key: keys.public_key_b64url,
    }))
}

/// Save or update a browser Web Push subscription (iOS PWA / Android / Desktop).
#[utoipa::path(
    post,
    path = "/api/v1/pawon/push/subscribe",
    tag = "Notifications",
    request_body = SubscribePushRequest,
    responses(
        (status = 200, description = "Push subscription saved", body = SubscribePushResponse),
        (status = 400, description = "Invalid subscription endpoint", body = ErrorResponse)
    )
)]
pub async fn subscribe_push(
    State(state): State<AppState>,
    Json(payload): Json<SubscribePushRequest>,
) -> Result<Json<SubscribePushResponse>, AppError> {
    let pool = require_db(&state)?;
    let endpoint = payload.endpoint.trim();
    if !endpoint.starts_with("https://") && !endpoint.starts_with("http://") {
        return Err(AppError::BadRequest(
            "Endpoint push harus berupa URL valid".to_string(),
        ));
    }

    sqlx::query(
        r#"
        INSERT INTO pawon_push_subscriptions (endpoint, p256dh, auth, user_agent, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (endpoint)
        DO UPDATE SET p256dh = EXCLUDED.p256dh,
                      auth = EXCLUDED.auth,
                      user_agent = COALESCE(EXCLUDED.user_agent, pawon_push_subscriptions.user_agent),
                      updated_at = NOW()
        "#,
    )
    .bind(endpoint)
    .bind(payload.keys.p256dh.trim())
    .bind(payload.keys.auth.trim())
    .bind(payload.user_agent.as_deref().map(str::trim))
    .execute(pool)
    .await?;

    Ok(Json(SubscribePushResponse {
        success: true,
        message: "Langganan Web Push tersimpan".to_string(),
    }))
}
