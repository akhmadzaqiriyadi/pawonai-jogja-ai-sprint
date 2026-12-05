use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
pub struct MasterListQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub search: Option<String>,
    pub low_stock_only: Option<bool>,
    pub category_id: Option<Uuid>,
    pub supplier_id: Option<Uuid>,
}

// --- Categories ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CategoryDto {
    pub id: Uuid,
    #[schema(example = "Bakpia & Kue")]
    pub name: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CategoryListResponse {
    pub success: bool,
    pub items: Vec<CategoryDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CategoryResponse {
    pub success: bool,
    pub data: CategoryDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CategoryPayload {
    #[schema(example = "Minuman Tradisional")]
    pub name: String,
}

// --- Suppliers ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SupplierDto {
    pub id: Uuid,
    #[schema(example = "Pak Slamet Telur")]
    pub name: String,
    #[schema(example = "081328001122")]
    pub phone: String,
    #[schema(example = "Pasar Beringharjo")]
    pub market_location: String,
    pub notes: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SupplierListResponse {
    pub success: bool,
    pub items: Vec<SupplierDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SupplierResponse {
    pub success: bool,
    pub data: SupplierDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SupplierPayload {
    pub name: String,
    pub phone: Option<String>,
    pub market_location: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSupplierPayload {
    pub name: Option<String>,
    pub phone: Option<String>,
    pub market_location: Option<String>,
    pub notes: Option<String>,
}

// --- Ingredients & Stock ---

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IngredientDto {
    pub id: Uuid,
    #[schema(example = "Keju Cheddar")]
    pub name: String,
    #[schema(example = "gr")]
    pub unit: String,
    #[schema(example = 300.0)]
    pub current_stock: f64,
    #[schema(example = 400.0)]
    pub min_threshold: f64,
    pub is_low_stock: bool,
    #[schema(example = 120)]
    pub last_unit_price: i64,
    #[schema(example = 110)]
    pub previous_unit_price: i64,
    pub price_delta_pct: f64,
    pub supplier_id: Option<Uuid>,
    pub supplier_name: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IngredientListResponse {
    pub success: bool,
    pub items: Vec<IngredientDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct IngredientResponse {
    pub success: bool,
    pub data: IngredientDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateIngredientPayload {
    pub name: String,
    pub unit: String,
    pub current_stock: Option<f64>,
    pub min_threshold: Option<f64>,
    pub last_unit_price: Option<i64>,
    pub supplier_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateIngredientPayload {
    pub name: Option<String>,
    pub unit: Option<String>,
    pub current_stock: Option<f64>,
    pub min_threshold: Option<f64>,
    pub last_unit_price: Option<i64>,
    pub supplier_id: Option<Uuid>,
}

// --- Products & BOM Recipes ---

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RecipeItemInput {
    pub ingredient_id: Uuid,
    #[schema(example = 80.0)]
    pub qty_per_unit: f64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RecipeItemDto {
    pub ingredient_id: Uuid,
    pub ingredient_name: String,
    pub unit: String,
    pub qty_per_unit: f64,
    pub last_unit_price: i64,
    pub line_cost: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ProductDto {
    pub id: Uuid,
    #[schema(example = "Bakpia Keju (Box 10)")]
    pub name: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    #[schema(example = 35000)]
    pub selling_price: i64,
    #[schema(example = "box")]
    pub unit: String,
    #[schema(example = 19100)]
    pub hpp: i64,
    #[schema(example = 15900)]
    pub margin_amount: i64,
    #[schema(example = 45.43)]
    pub margin_pct: f64,
    pub recipes: Vec<RecipeItemDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ProductListResponse {
    pub success: bool,
    pub items: Vec<ProductDto>,
    pub total: i64,
    pub page: i64,
    pub limit: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ProductResponse {
    pub success: bool,
    pub data: ProductDto,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateProductPayload {
    pub name: String,
    pub category_id: Option<Uuid>,
    pub selling_price: i64,
    pub unit: Option<String>,
    pub recipes: Vec<RecipeItemInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProductPayload {
    pub name: Option<String>,
    pub category_id: Option<Uuid>,
    pub selling_price: Option<i64>,
    pub unit: Option<String>,
    pub recipes: Option<Vec<RecipeItemInput>>,
}
