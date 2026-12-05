use redis::aio::ConnectionManager;
use sqlx::PgPool;
use tokio::sync::broadcast;

use crate::{config::AppConfig, models::ai_realtime::RealtimeEvent};

/// Shared application state injected into Axum handlers.
#[derive(Clone)]
#[allow(dead_code)]
pub struct AppState {
    pub db: Option<PgPool>,
    pub redis: Option<ConnectionManager>,
    pub http: reqwest::Client,
    pub config: AppConfig,
    pub realtime_tx: broadcast::Sender<RealtimeEvent>,
}

impl AppState {
    pub fn new(db: Option<PgPool>, redis: Option<ConnectionManager>, config: AppConfig) -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .expect("failed to build reqwest client");
        let (realtime_tx, _) = broadcast::channel(256);

        Self {
            db,
            redis,
            http,
            config,
            realtime_tx,
        }
    }

    pub fn publish_realtime(&self, event: RealtimeEvent) {
        let _ = self.realtime_tx.send(event);
    }
}
