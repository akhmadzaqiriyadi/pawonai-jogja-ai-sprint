use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use chrono::{DateTime, Duration, Utc};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    error::{AppError, ErrorResponse},
    models::auth_store::{
        AuthMeResponse, LoginRequest, LoginResponse, MessageResponse, UpdateProfileRequest,
        UserInfo,
    },
    routes::store::record_activity_log,
    state::AppState,
};

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

fn extract_bearer_token(headers: &HeaderMap) -> Result<String, AppError> {
    let raw = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::Unauthorized("Missing Authorization header".to_string()))?;

    let token = raw
        .strip_prefix("Bearer ")
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| AppError::Unauthorized("Invalid Bearer token format".to_string()))?;

    Ok(token.to_string())
}

pub async fn authenticate_user(
    pool: &PgPool,
    headers: &HeaderMap,
) -> Result<(String, UserInfo), AppError> {
    let token = extract_bearer_token(headers)?;

    let row = sqlx::query(
        r#"
        SELECT u.id, u.phone, u.full_name, u.role
        FROM pawon_sessions s
        JOIN pawon_users u ON u.id = s.user_id
        WHERE s.token = $1
          AND s.expires_at > NOW()
          AND u.is_active = TRUE
        "#,
    )
    .bind(&token)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Session expired or invalid".to_string()))?;

    let user = UserInfo {
        id: row.get("id"),
        phone: row.get("phone"),
        full_name: row.get("full_name"),
        role: row.get("role"),
    };

    Ok((token, user))
}

/// Login with phone number and 6-digit PIN.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/auth/login",
    tag = "Auth",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Login successful", body = LoginResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Invalid phone or PIN", body = ErrorResponse)
    )
)]
pub async fn auth_login(
    State(state): State<AppState>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let pool = require_db(&state)?;
    let phone = payload.phone.trim().to_string();
    let pin = payload.pin.trim().to_string();

    if phone.is_empty() || pin.len() != 6 || !pin.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::BadRequest(
            "Phone is required and PIN must be 6 digits".to_string(),
        ));
    }

    let row = sqlx::query(
        r#"
        SELECT id, phone, full_name, role
        FROM pawon_users
        WHERE phone = $1
          AND pin_hash = encode(sha256(('pawon_pin_salt_2026:' || $2)::bytea), 'hex')
          AND is_active = TRUE
        "#,
    )
    .bind(&phone)
    .bind(&pin)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Nomor HP atau PIN salah".to_string()))?;

    let user = UserInfo {
        id: row.get("id"),
        phone: row.get("phone"),
        full_name: row.get("full_name"),
        role: row.get("role"),
    };

    let token = format!("pw_{}", Uuid::new_v4().simple());
    let expires_at: DateTime<Utc> = Utc::now() + Duration::days(7);

    sqlx::query(
        r#"
        INSERT INTO pawon_sessions (token, user_id, expires_at)
        VALUES ($1, $2, $3)
        "#,
    )
    .bind(&token)
    .bind(user.id)
    .bind(expires_at)
    .execute(pool)
    .await?;

    record_activity_log(
        pool,
        "sistem",
        "Sesi",
        "Login ke PawonAI",
        &format!("{} masuk ke aplikasi", user.full_name),
        0,
    )
    .await?;

    Ok(Json(LoginResponse {
        success: true,
        token,
        expires_at,
        user,
    }))
}

/// Logout and revoke current session token.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/auth/logout",
    tag = "Auth",
    responses(
        (status = 200, description = "Logged out", body = MessageResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn auth_logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(StatusCode, Json<MessageResponse>), AppError> {
    let pool = require_db(&state)?;
    let (token, user) = authenticate_user(pool, &headers).await?;

    sqlx::query("DELETE FROM pawon_sessions WHERE token = $1")
        .bind(&token)
        .execute(pool)
        .await?;

    record_activity_log(
        pool,
        "sistem",
        "Sesi",
        "Logout dari PawonAI",
        &format!("{} keluar dari aplikasi", user.full_name),
        0,
    )
    .await?;

    Ok((
        StatusCode::OK,
        Json(MessageResponse {
            success: true,
            message: "Berhasil keluar".to_string(),
        }),
    ))
}

/// Get current authenticated user profile.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/auth/me",
    tag = "Auth",
    responses(
        (status = 200, description = "Current user", body = AuthMeResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn auth_me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<AuthMeResponse>, AppError> {
    let pool = require_db(&state)?;
    let (_, user) = authenticate_user(pool, &headers).await?;

    Ok(Json(AuthMeResponse {
        success: true,
        user,
    }))
}

/// Update current user's name, phone, or PIN.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/auth/me",
    tag = "Auth",
    request_body = UpdateProfileRequest,
    responses(
        (status = 200, description = "Profile updated", body = AuthMeResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn auth_update_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<UpdateProfileRequest>,
) -> Result<Json<AuthMeResponse>, AppError> {
    let pool = require_db(&state)?;
    let (_, current) = authenticate_user(pool, &headers).await?;

    let full_name = payload
        .full_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.full_name)
        .to_string();

    let phone = payload
        .phone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.phone)
        .to_string();

    if let Some(ref new_pin) = payload.new_pin {
        let trimmed = new_pin.trim();
        if trimmed.len() != 6 || !trimmed.chars().all(|c| c.is_ascii_digit()) {
            return Err(AppError::BadRequest("newPin must be 6 digits".to_string()));
        }
        sqlx::query(
            r#"
            UPDATE pawon_users
            SET full_name = $1,
                phone = $2,
                pin_hash = encode(sha256(('pawon_pin_salt_2026:' || $3)::bytea), 'hex'),
                updated_at = NOW()
            WHERE id = $4
            "#,
        )
        .bind(&full_name)
        .bind(&phone)
        .bind(trimmed)
        .bind(current.id)
        .execute(pool)
        .await?;
    } else {
        sqlx::query(
            r#"
            UPDATE pawon_users
            SET full_name = $1,
                phone = $2,
                updated_at = NOW()
            WHERE id = $3
            "#,
        )
        .bind(&full_name)
        .bind(&phone)
        .bind(current.id)
        .execute(pool)
        .await?;
    }

    record_activity_log(
        pool,
        "sistem",
        "Edit",
        "Update Profil Akun",
        &format!("Profil akun diperbarui ({full_name})"),
        0,
    )
    .await?;

    Ok(Json(AuthMeResponse {
        success: true,
        user: UserInfo {
            id: current.id,
            phone,
            full_name,
            role: current.role,
        },
    }))
}
