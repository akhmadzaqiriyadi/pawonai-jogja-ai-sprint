use utoipa::OpenApi;

use crate::{
    error::ErrorResponse,
    models::auth_store::{
        ActivityLogDto, ActivityLogsPageResponse, AuthMeResponse, DemoClockDto, DemoClockResponse,
        LoginRequest, LoginResponse, MessageResponse, StoreProfileDto, StoreProfileResponse,
        UpdateDemoClockRequest, UpdateProfileRequest, UpdateStoreProfileRequest, UserInfo,
    },
    routes::health::HealthResponse,
};

#[derive(OpenApi)]
#[openapi(
    info(
        title = "PawonAI API",
        version = "0.1.0",
        description = "PawonAI Backend API (Jogja AI Innovation Sprint 2026)"
    ),
    paths(
        crate::routes::health::health_check,
        crate::routes::auth::auth_login,
        crate::routes::auth::auth_logout,
        crate::routes::auth::auth_me,
        crate::routes::auth::auth_update_profile,
        crate::routes::store::get_store_profile,
        crate::routes::store::update_store_profile,
        crate::routes::store::get_demo_clock,
        crate::routes::store::update_demo_clock,
        crate::routes::store::list_activity_logs,
    ),
    components(
        schemas(
            HealthResponse,
            ErrorResponse,
            LoginRequest,
            LoginResponse,
            AuthMeResponse,
            UpdateProfileRequest,
            UserInfo,
            MessageResponse,
            StoreProfileDto,
            StoreProfileResponse,
            UpdateStoreProfileRequest,
            DemoClockDto,
            DemoClockResponse,
            UpdateDemoClockRequest,
            ActivityLogDto,
            ActivityLogsPageResponse,
        )
    ),
    tags(
        (name = "Health", description = "Service & database health endpoints"),
        (name = "Auth", description = "PIN-based session authentication"),
        (name = "Store", description = "Warung profile & target margin settings"),
        (name = "Demo Clock", description = "Demo time simulator (Pagi/Siang/Sore/Malam)"),
        (name = "Activity Logs", description = "Audit trail for store mutations")
    )
)]
pub struct ApiDoc;
