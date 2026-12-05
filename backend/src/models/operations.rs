use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use crate::models::{auth_store::DemoClockDto, master::IngredientDto};

// --- List Query Params ---

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct ShoppingListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub search: Option<String>,
    pub is_checked: Option<bool>,
    pub supplier_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub search: Option<String>,
    pub source_type: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct OrderListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub search: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct SaleListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub search: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
}

// --- Shopping Items ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShoppingItemDto {
    pub id: Uuid,
    pub name: String,
    pub qty_amount: f64,
    pub unit: String,
    pub estimated_cost: i64,
    pub supplier_id: Option<Uuid>,
    pub supplier_name: Option<String>,
    pub is_checked: bool,
    pub notes: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShoppingListResponse {
    pub success: bool,
    pub items: Vec<ShoppingItemDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ShoppingItemResponse {
    pub success: bool,
    pub data: ShoppingItemDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateShoppingItemPayload {
    pub name: String,
    pub qty_amount: f64,
    pub unit: String,
    pub estimated_cost: Option<i64>,
    pub supplier_id: Option<Uuid>,
    pub is_checked: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateShoppingItemPayload {
    pub name: Option<String>,
    pub qty_amount: Option<f64>,
    pub unit: Option<String>,
    pub estimated_cost: Option<i64>,
    pub supplier_id: Option<Uuid>,
    pub is_checked: Option<bool>,
    pub notes: Option<String>,
}

// --- Purchases (Kulakan) ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseItemInput {
    pub ingredient_id: Uuid,
    pub qty: f64,
    pub unit_price: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseItemDto {
    pub id: Uuid,
    pub ingredient_id: Uuid,
    pub ingredient_name: String,
    pub unit: String,
    pub qty: f64,
    pub unit_price: i64,
    pub previous_unit_price: i64,
    pub price_delta_pct: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseDto {
    pub id: Uuid,
    pub source_type: String,
    pub raw_transcript: String,
    pub total_spent: i64,
    pub items: Vec<PurchaseItemDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseListResponse {
    pub success: bool,
    pub items: Vec<PurchaseDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PurchaseResponse {
    pub success: bool,
    pub data: PurchaseDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreatePurchasePayload {
    pub source_type: Option<String>,
    pub raw_transcript: Option<String>,
    pub items: Vec<PurchaseItemInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePurchasePayload {
    pub raw_transcript: Option<String>,
    pub items: Option<Vec<PurchaseItemInput>>,
}

// --- Orders (Pesanan Masuk) ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OrderItemInput {
    pub product_id: Uuid,
    pub qty: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OrderItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub unit: String,
    pub qty: f64,
    pub subtotal: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OrderDto {
    pub id: Uuid,
    pub customer_name: String,
    pub raw_text: String,
    pub total_amount: i64,
    pub status: String,
    pub items: Vec<OrderItemDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OrderListResponse {
    pub success: bool,
    pub items: Vec<OrderDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct OrderResponse {
    pub success: bool,
    pub data: OrderDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateOrderPayload {
    pub customer_name: String,
    pub raw_text: Option<String>,
    pub status: Option<String>,
    pub items: Vec<OrderItemInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateOrderPayload {
    pub customer_name: Option<String>,
    pub raw_text: Option<String>,
    pub status: Option<String>,
    pub items: Option<Vec<OrderItemInput>>,
}

// --- Sales (Kasir POS) ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaleItemInput {
    pub product_id: Uuid,
    pub qty: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaleItemDto {
    pub id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub unit: String,
    pub qty: f64,
    pub unit_price: i64,
    pub unit_hpp: i64,
    pub subtotal_revenue: i64,
    pub subtotal_hpp: i64,
    pub subtotal_profit: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaleDto {
    pub id: Uuid,
    pub note: String,
    pub total_revenue: i64,
    pub total_hpp: i64,
    pub total_profit: i64,
    pub items: Vec<SaleItemDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaleListResponse {
    pub success: bool,
    pub items: Vec<SaleDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SaleResponse {
    pub success: bool,
    pub data: SaleDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateSalePayload {
    pub note: Option<String>,
    pub items: Vec<SaleItemInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSalePayload {
    pub note: Option<String>,
    pub items: Option<Vec<SaleItemInput>>,
}

// --- Dashboard Summary ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummaryDto {
    pub total_revenue: i64,
    pub total_hpp: i64,
    pub total_profit: i64,
    pub avg_margin_pct: f64,
    pub sales_count: i64,
    pub pending_orders_count: i64,
    pub shopping_items_count: i64,
    pub low_stock_count: usize,
    pub low_stock_ingredients: Vec<IngredientDto>,
    pub demo_clock: DemoClockDto,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummaryResponse {
    pub success: bool,
    pub data: DashboardSummaryDto,
}
