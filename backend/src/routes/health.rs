use axum::{Json, extract::State};
use chrono::{DateTime, Utc};
use serde::Serialize;
use utoipa::ToSchema;

use crate::state::AppState;

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HealthResponse {
    #[schema(example = true)]
    pub success: bool,
    #[schema(example = "pawon-ai-be")]
    pub service: &'static str,
    #[schema(example = "ok")]
    pub status: &'static str,
    #[schema(example = "not_configured")]
    pub database: &'static str,
    #[schema(example = "not_configured")]
    pub redis: &'static str,
    #[schema(example = "0.1.0")]
    pub version: &'static str,
    pub timestamp: DateTime<Utc>,
}

/// Health check endpoint for service, PostgreSQL, and Redis connectivity.
#[utoipa::path(
    get,
    path = "/api/v1/health",
    tag = "Health",
    responses(
        (status = 200, description = "Service is healthy", body = HealthResponse)
    )
)]
pub async fn health_check(State(state): State<AppState>) -> Json<HealthResponse> {
    let database = match &state.db {
        Some(pool) => {
            if sqlx::query_scalar::<_, i32>("SELECT 1")
                .fetch_one(pool)
                .await
                .is_ok()
            {
                "connected"
            } else {
                "disconnected"
            }
        }
        None => "not_configured",
    };

    let redis = match &state.redis {
        Some(conn) => {
            let mut client = conn.clone();
            if redis::cmd("PING")
                .query_async::<String>(&mut client)
                .await
                .is_ok()
            {
                "connected"
            } else {
                "disconnected"
            }
        }
        None => "not_configured",
    };

    Json(HealthResponse {
        success: true,
        service: "pawon-ai-be",
        status: "ok",
        database,
        redis,
        version: env!("CARGO_PKG_VERSION"),
        timestamp: Utc::now(),
    })
}
