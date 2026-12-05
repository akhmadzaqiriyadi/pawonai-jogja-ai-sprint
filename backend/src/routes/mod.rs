pub mod auth;
pub mod health;
pub mod store;

use axum::{
    Router,
    routing::{get, post},
};

use crate::state::AppState;

pub fn router() -> Router<AppState> {
    let pawon_routes = Router::new()
        .route("/auth/login", post(auth::auth_login))
        .route("/auth/logout", post(auth::auth_logout))
        .route(
            "/auth/me",
            get(auth::auth_me).patch(auth::auth_update_profile),
        )
        .route(
            "/store-profile",
            get(store::get_store_profile)
                .patch(store::update_store_profile)
                .put(store::update_store_profile),
        )
        .route(
            "/demo-clock",
            get(store::get_demo_clock)
                .patch(store::update_demo_clock)
                .put(store::update_demo_clock),
        )
        .route("/activity-logs", get(store::list_activity_logs));

    Router::new()
        .route("/health", get(health::health_check))
        .route("/api/v1/health", get(health::health_check))
        .nest("/api/v1/pawon", pawon_routes)
}
