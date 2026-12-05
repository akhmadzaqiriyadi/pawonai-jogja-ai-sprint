use utoipa::OpenApi;

use crate::{error::ErrorResponse, routes::health::HealthResponse};

#[derive(OpenApi)]
#[openapi(
    info(
        title = "PawonAI API",
        version = "0.1.0",
        description = "PawonAI Backend API (Jogja AI Innovation Sprint 2026)"
    ),
    paths(
        crate::routes::health::health_check,
    ),
    components(
        schemas(HealthResponse, ErrorResponse)
    ),
    tags(
        (name = "Health", description = "Service & database health endpoints")
    )
)]
pub struct ApiDoc;
