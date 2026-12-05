use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::ai::knowledge_base::{ChatTurn, StructuredAiDecision};

// --- Real-Time WebSocket Event ---

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RealtimeEvent {
    pub event_type: String,
    pub domain: String,
    pub message: String,
    pub invalidate_keys: Vec<String>,
    pub timestamp: DateTime<Utc>,
}

// --- AI Requests & HITL Proposals ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VoiceCommandPayload {
    #[schema(example = "tuku keju 200 gr 22 ewu")]
    pub transcript: Option<String>,
    pub audio_base64: Option<String>,
    pub mime_type: Option<String>,
    pub auto_execute: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ScanReceiptPayload {
    pub image_base64: Option<String>,
    pub mime_type: Option<String>,
    #[schema(example = "Nota Toko Jaya: Keju Cheddar 500 gr Rp55.000")]
    pub ocr_hint: Option<String>,
    pub auto_execute: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CopilotPayload {
    #[schema(example = "Stok apa yang menipis hari ini?")]
    pub message: String,
    pub auto_execute: Option<bool>,
    #[serde(default)]
    pub history: Vec<ChatTurn>,
}

// --- AI Feedback Loop ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiFeedbackPayload {
    pub proposal_id: Option<Uuid>,
    #[schema(example = "catat pesanan 5 box")]
    pub user_message: String,
    #[schema(example = "Perlu klarifikasi varian bakpia")]
    pub ai_reply: String,
    #[schema(example = "down")]
    pub rating: String,
    #[schema(example = "Maksud saya Bakpia Kacang Hijau 5 box")]
    pub correction_note: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiFeedbackDto {
    pub id: Uuid,
    pub proposal_id: Option<Uuid>,
    pub user_message: String,
    pub ai_reply: String,
    pub rating: String,
    pub correction_note: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiFeedbackResponse {
    pub success: bool,
    pub message: String,
    pub data: AiFeedbackDto,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiProposalDto {
    pub id: Uuid,
    pub intent: String,
    pub parser_mode: String,
    pub confidence: f64,
    pub transcript: String,
    pub summary: String,
    pub assistant_reply: String,
    pub payload_json: Value,
    pub status: String,
    pub executed_entity_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiCommandResponse {
    pub success: bool,
    pub executed: bool,
    pub proposal: Option<AiProposalDto>,
    #[serde(flatten)]
    pub decision: StructuredAiDecision,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct ProposalListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub status: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiProposalListResponse {
    pub success: bool,
    pub items: Vec<AiProposalDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiProposalActionResponse {
    pub success: bool,
    pub message: String,
    pub data: AiProposalDto,
}

// --- AI Business Insights ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiInsightsDto {
    pub business_score: i64,
    pub best_margin_product: Option<String>,
    pub low_margin_alerts: Vec<String>,
    pub low_stock_alerts: Vec<String>,
    pub estimated_restock_cost: i64,
    pub recommendation: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AiInsightsResponse {
    pub success: bool,
    pub data: AiInsightsDto,
}

// --- Notifications ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NotificationDto {
    pub id: Uuid,
    pub notif_type: String,
    pub title: String,
    pub message: String,
    pub is_read: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct NotificationListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub unread_only: Option<bool>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NotificationListResponse {
    pub success: bool,
    pub items: Vec<NotificationDto>,
    pub unread_count: i64,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NotificationResponse {
    pub success: bool,
    pub data: NotificationDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateNotificationPayload {
    pub notif_type: Option<String>,
    pub title: String,
    pub message: String,
}

// --- Cron Reminders ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReminderDto {
    pub id: Uuid,
    pub title: String,
    pub schedule_hhmm: String,
    pub frequency: String,
    pub reminder_type: String,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReminderListResponse {
    pub success: bool,
    pub items: Vec<ReminderDto>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ReminderResponse {
    pub success: bool,
    pub data: ReminderDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateReminderPayload {
    pub title: String,
    pub schedule_hhmm: String,
    pub frequency: Option<String>,
    pub reminder_type: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateReminderPayload {
    pub title: Option<String>,
    pub schedule_hhmm: Option<String>,
    pub frequency: Option<String>,
    pub reminder_type: Option<String>,
    pub is_active: Option<bool>,
}

// --- Web Push (VAPID) ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VapidPublicKeyResponse {
    pub success: bool,
    pub public_key: String,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PushSubscriptionKeys {
    pub p256dh: String,
    pub auth: String,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SubscribePushRequest {
    pub endpoint: String,
    pub keys: PushSubscriptionKeys,
    pub user_agent: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SubscribePushResponse {
    pub success: bool,
    pub message: String,
}
