use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LoginRequest {
    #[schema(example = "081227009988")]
    pub phone: String,
    #[schema(example = "123456")]
    pub pin: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UserInfo {
    pub id: Uuid,
    #[schema(example = "081227009988")]
    pub phone: String,
    #[schema(example = "Bu Sari")]
    pub full_name: String,
    #[schema(example = "owner")]
    pub role: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct LoginResponse {
    pub success: bool,
    pub token: String,
    pub expires_at: DateTime<Utc>,
    pub user: UserInfo,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AuthMeResponse {
    pub success: bool,
    pub user: UserInfo,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProfileRequest {
    #[schema(example = "Bu Sari Jogja")]
    pub full_name: Option<String>,
    #[schema(example = "081227009988")]
    pub phone: Option<String>,
    #[schema(example = "654321")]
    pub new_pin: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StoreProfileDto {
    pub id: Uuid,
    #[schema(example = "Bakpia & Dapur Pawon Jogja")]
    pub store_name: String,
    #[schema(example = "Bu Sari")]
    pub owner_name: String,
    #[schema(example = "081227009988")]
    pub phone: String,
    #[schema(example = "Jl. Malioboro No. 42, Yogyakarta")]
    pub address: String,
    #[schema(example = 35.0)]
    pub target_margin_pct: f64,
    #[schema(example = "05:30")]
    pub demo_time_override: Option<String>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct StoreProfileResponse {
    pub success: bool,
    pub data: StoreProfileDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStoreProfileRequest {
    pub store_name: Option<String>,
    pub owner_name: Option<String>,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub target_margin_pct: Option<f64>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DemoClockDto {
    /// Null when running in real-time Live WIB mode, or "HH:MM" when simulating.
    #[schema(example = "05:30")]
    pub demo_time_override: Option<String>,
    #[schema(example = "05:30")]
    pub effective_time_wib: String,
    #[schema(example = "pagi")]
    pub period: String,
    #[schema(example = "Halo Pagi")]
    pub greeting: String,
    pub is_simulated: bool,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DemoClockResponse {
    pub success: bool,
    pub data: DemoClockDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDemoClockRequest {
    /// Set "HH:MM" (24h, e.g. "05:30", "12:30", "18:00", "20:30") or null to return to Live WIB.
    #[schema(example = "05:30")]
    pub demo_time_override: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminVerifyPinRequest {
    #[schema(example = "000000")]
    pub pin: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminVerifyPinResponse {
    pub success: bool,
    pub verified: bool,
    pub message: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogDto {
    pub id: Uuid,
    #[schema(example = "sistem")]
    pub activity_type: String,
    #[schema(example = "Sesi")]
    pub action_label: String,
    #[schema(example = "Login ke PawonAI")]
    pub title: String,
    #[schema(example = "Bu Sari masuk ke aplikasi")]
    pub description: String,
    #[schema(example = 0)]
    pub amount_idr: i64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    #[serde(rename = "type")]
    pub activity_type: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogsPageResponse {
    pub success: bool,
    pub items: Vec<ActivityLogDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MessageResponse {
    pub success: bool,
    pub message: String,
}
