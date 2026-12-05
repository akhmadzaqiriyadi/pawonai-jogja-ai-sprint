use sqlx::PgPool;

use crate::config::AppConfig;

/// Shared application state injected into Axum handlers.
#[derive(Clone)]
#[allow(dead_code)]
pub struct AppState {
    pub db: Option<PgPool>,
    pub http: reqwest::Client,
    pub config: AppConfig,
}

impl AppState {
    pub fn new(db: Option<PgPool>, config: AppConfig) -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .expect("failed to build reqwest client");

        Self { db, http, config }
    }
}
