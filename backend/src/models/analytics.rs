use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

// --- POS AI Upsell / Smart Cart Suggest ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PosCartItemInput {
    pub product_id: Option<Uuid>,
    pub product_name: Option<String>,
    pub qty: Option<f64>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PosSuggestPayload {
    #[serde(default)]
    pub cart_items: Vec<PosCartItemInput>,
    #[schema(example = "Oleh-oleh keluarga dari luar kota")]
    pub customer_note: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PosSuggestionItem {
    pub product_id: Uuid,
    pub product_name: String,
    pub category_name: Option<String>,
    pub selling_price: i64,
    pub hpp: i64,
    pub margin_pct: f64,
    pub co_occurrence_count: i64,
    pub bundle_tag: String,
    pub reason: String,
    pub pitch_script: String,
    pub confidence: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PosSuggestResponse {
    pub success: bool,
    pub parser_mode: String,
    pub strategy_summary: String,
    pub suggestions: Vec<PosSuggestionItem>,
}

// --- Analytics Report & Menu Engineering Matrix ---

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsReportQuery {
    /// Lookback window in days (1..=90, default 7)
    pub days: Option<i64>,
    /// Optional category UUID filter for product & Menu Engineering breakdown
    pub category_id: Option<Uuid>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsSummaryDto {
    pub days: i64,
    pub total_revenue: i64,
    pub total_hpp: i64,
    pub total_profit: i64,
    pub avg_margin_pct: f64,
    pub food_cost_ratio_pct: f64,
    pub food_cost_status: String,
    pub target_margin_pct: f64,
    pub sales_count: i64,
    pub total_units_sold: f64,
    pub total_purchases: i64,
    pub orders_count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DailyAnalyticsPoint {
    pub date: String,
    pub revenue: i64,
    pub hpp: i64,
    pub profit: i64,
    pub sales_count: i64,
    pub purchases_spent: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CategoryAnalyticsDto {
    pub category_id: Option<Uuid>,
    pub category_name: String,
    pub units_sold: f64,
    pub revenue: i64,
    pub hpp: i64,
    pub profit: i64,
    pub margin_pct: f64,
    pub revenue_share_pct: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MenuEngineeringItemDto {
    pub product_id: Uuid,
    pub product_name: String,
    pub category_name: Option<String>,
    pub selling_price: i64,
    pub hpp: i64,
    pub contribution_margin: i64,
    pub margin_pct: f64,
    pub food_cost_pct: f64,
    pub units_sold: f64,
    pub total_revenue: i64,
    pub total_profit: i64,
    pub quadrant: String,
    pub action_advice: String,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MenuEngineeringSummaryDto {
    pub avg_units_sold: f64,
    pub avg_contribution_margin: f64,
    pub star_count: i64,
    pub plowhorse_count: i64,
    pub puzzle_count: i64,
    pub dog_count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsReportDto {
    pub summary: AnalyticsSummaryDto,
    pub daily_series: Vec<DailyAnalyticsPoint>,
    pub category_breakdown: Vec<CategoryAnalyticsDto>,
    pub menu_engineering_summary: MenuEngineeringSummaryDto,
    pub menu_engineering: Vec<MenuEngineeringItemDto>,
    pub ai_summary: String,
    pub recommendations: Vec<String>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsReportResponse {
    pub success: bool,
    pub data: AnalyticsReportDto,
}
