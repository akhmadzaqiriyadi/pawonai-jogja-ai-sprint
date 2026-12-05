use std::time::Duration;

use chrono::{FixedOffset, Timelike, Utc};
use pawon_ai_be::{
    build_app, config::AppConfig, routes::notifications::evaluate_due_reminders_for_hhmm,
    state::AppState,
};
use sqlx::postgres::PgPoolOptions;
use tokio::net::TcpListener;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

fn init_tracing(config: &AppConfig) {
    let env_filter = tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| "pawon_ai_be=debug,tower_http=info".into());

    if config.is_production() {
        tracing_subscriber::registry()
            .with(env_filter)
            .with(tracing_subscriber::fmt::layer().json())
            .init();
    } else {
        tracing_subscriber::registry()
            .with(env_filter)
            .with(tracing_subscriber::fmt::layer())
            .init();
    }
}

#[tokio::main]
async fn main() {
    let config = AppConfig::from_env().expect("failed to load configuration");
    init_tracing(&config);

    let db = match &config.database_url {
        Some(url) => {
            let pool = PgPoolOptions::new()
                .max_connections(config.db_max_connections)
                .connect(url)
                .await
                .expect("failed to connect to PostgreSQL");
            sqlx::migrate!("./migrations")
                .run(&pool)
                .await
                .expect("failed to run SQLx migrations");
            tracing::info!("PostgreSQL connected & migrations applied");
            Some(pool)
        }
        None => {
            tracing::info!("DATABASE_URL not set; running without database pool");
            None
        }
    };

    let redis = match &config.redis_url {
        Some(url) => match redis::Client::open(url.as_str()) {
            Ok(client) => match redis::aio::ConnectionManager::new(client).await {
                Ok(manager) => {
                    tracing::info!("Redis connected");
                    Some(manager)
                }
                Err(err) => {
                    tracing::warn!(error = %err, "Failed to connect to Redis; continuing without Redis");
                    None
                }
            },
            Err(err) => {
                tracing::warn!(error = %err, "Invalid REDIS_URL; continuing without Redis");
                None
            }
        },
        None => {
            tracing::info!("REDIS_URL not set; running without Redis");
            None
        }
    };

    let bind_addr = config.bind_addr();
    let state = AppState::new(db, redis, config);

    // Background 60-second WIB reminder evaluator
    let bg_state = state.clone();
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        let wib = FixedOffset::east_opt(7 * 3600).expect("valid +07:00 offset");
        loop {
            interval.tick().await;
            if let Some(pool) = &bg_state.db {
                let now_wib = Utc::now().with_timezone(&wib);
                let hhmm = format!("{:02}:{:02}", now_wib.hour(), now_wib.minute());
                if let Err(err) =
                    evaluate_due_reminders_for_hhmm(&bg_state, pool, &hhmm, false).await
                {
                    tracing::warn!(error = %err, "Reminder evaluation tick failed");
                }
            }
        }
    });

    let app = build_app(state);

    let listener = TcpListener::bind(&bind_addr)
        .await
        .expect("failed to bind TCP listener");
    tracing::info!(addr = %bind_addr, docs = %format!("http://{bind_addr}/docs"), "PawonAI backend listening");

    axum::serve(listener, app)
        .await
        .expect("server terminated with error");
}
