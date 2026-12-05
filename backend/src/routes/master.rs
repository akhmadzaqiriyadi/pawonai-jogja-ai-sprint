use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    error::{AppError, ErrorResponse},
    models::{
        auth_store::MessageResponse,
        calc_total_pages, clamp_pagination,
        master::{
            CategoryDto, CategoryListResponse, CategoryPayload, CategoryResponse,
            CreateIngredientPayload, CreateProductPayload, IngredientDto, IngredientListResponse,
            IngredientResponse, MasterListQuery, ProductDto, ProductListResponse, ProductResponse,
            RecipeItemDto, SupplierDto, SupplierListResponse, SupplierPayload, SupplierResponse,
            UpdateIngredientPayload, UpdateProductPayload, UpdateSupplierPayload,
        },
        sanitize_search_pattern,
    },
    routes::{auth::authenticate_user, store::record_activity_log},
    state::AppState,
};

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

pub fn map_ingredient_row(row: &sqlx::postgres::PgRow) -> IngredientDto {
    let current_stock: f64 = row.get("current_stock");
    let min_threshold: f64 = row.get("min_threshold");
    let last_unit_price: i64 = row.get("last_unit_price");
    let previous_unit_price: i64 = row.get("previous_unit_price");
    let price_delta_pct = if previous_unit_price > 0 {
        ((last_unit_price - previous_unit_price) as f64 / previous_unit_price as f64) * 100.0
    } else {
        0.0
    };

    IngredientDto {
        id: row.get("id"),
        name: row.get("name"),
        unit: row.get("unit"),
        current_stock,
        min_threshold,
        is_low_stock: current_stock <= min_threshold,
        last_unit_price,
        previous_unit_price,
        price_delta_pct: (price_delta_pct * 100.0).round() / 100.0,
        supplier_id: row.get("supplier_id"),
        supplier_name: row.get("supplier_name"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

async fn fetch_ingredient_by_id(pool: &PgPool, id: Uuid) -> Result<IngredientDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT i.id, i.name, i.unit, i.current_stock, i.min_threshold,
               i.last_unit_price, i.previous_unit_price, i.supplier_id,
               s.name AS supplier_name, i.created_at, i.updated_at
        FROM ingredients i
        LEFT JOIN suppliers s ON s.id = i.supplier_id AND s.deleted_at IS NULL
        WHERE i.id = $1 AND i.deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Bahan tidak ditemukan".to_string()))?;

    Ok(map_ingredient_row(&row))
}

async fn fetch_product_recipes(
    pool: &PgPool,
    product_id: Uuid,
) -> Result<Vec<RecipeItemDto>, AppError> {
    let rows = sqlx::query(
        r#"
        SELECT r.ingredient_id, i.name AS ingredient_name, i.unit,
               r.qty_per_unit, i.last_unit_price
        FROM product_recipes r
        JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
        WHERE r.product_id = $1
        ORDER BY i.name ASC
        "#,
    )
    .bind(product_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| {
            let qty_per_unit: f64 = r.get("qty_per_unit");
            let last_unit_price: i64 = r.get("last_unit_price");
            let line_cost = (qty_per_unit * last_unit_price as f64).round() as i64;
            RecipeItemDto {
                ingredient_id: r.get("ingredient_id"),
                ingredient_name: r.get("ingredient_name"),
                unit: r.get("unit"),
                qty_per_unit,
                last_unit_price,
                line_cost,
            }
        })
        .collect())
}

async fn hydrate_product(
    pool: &PgPool,
    row: sqlx::postgres::PgRow,
) -> Result<ProductDto, AppError> {
    let id: Uuid = row.get("id");
    let selling_price: i64 = row.get("selling_price");
    let recipes = fetch_product_recipes(pool, id).await?;
    let hpp: i64 = recipes.iter().map(|item| item.line_cost).sum();
    let margin_amount = selling_price - hpp;
    let margin_pct = if selling_price > 0 {
        ((margin_amount as f64 / selling_price as f64) * 10000.0).round() / 100.0
    } else {
        0.0
    };

    Ok(ProductDto {
        id,
        name: row.get("name"),
        category_id: row.get("category_id"),
        category_name: row.get("category_name"),
        selling_price,
        unit: row.get("unit"),
        hpp,
        margin_amount,
        margin_pct,
        recipes,
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

async fn fetch_product_by_id(pool: &PgPool, id: Uuid) -> Result<ProductDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT p.id, p.name, p.category_id, c.name AS category_name,
               p.selling_price, p.unit, p.created_at, p.updated_at
        FROM products p
        LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
        WHERE p.id = $1 AND p.deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Menu tidak ditemukan".to_string()))?;

    hydrate_product(pool, row).await
}

// ==================== CATEGORIES ====================

/// List active menu categories with pagination and search filter.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/categories",
    tag = "Categories",
    params(MasterListQuery),
    responses(
        (status = 200, description = "Category list", body = CategoryListResponse)
    )
)]
pub async fn list_categories(
    State(state): State<AppState>,
    Query(query): Query<MasterListQuery>,
) -> Result<Json<CategoryListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());

    let total: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM categories WHERE deleted_at IS NULL AND ($1::TEXT IS NULL OR name ILIKE $1 ESCAPE '\\')",
    )
    .bind(&search)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT id, name, created_at, updated_at
        FROM categories
        WHERE deleted_at IS NULL
          AND ($1::TEXT IS NULL OR name ILIKE $1 ESCAPE '\')
        ORDER BY name ASC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(&search)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| CategoryDto {
            id: r.get("id"),
            name: r.get("name"),
            created_at: r.get("created_at"),
            updated_at: r.get("updated_at"),
        })
        .collect();

    Ok(Json(CategoryListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Create a new category.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/categories",
    tag = "Categories",
    request_body = CategoryPayload,
    responses(
        (status = 200, description = "Category created", body = CategoryResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_category(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CategoryPayload>,
) -> Result<Json<CategoryResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::BadRequest(
            "Nama kategori wajib diisi".to_string(),
        ));
    }

    let row = sqlx::query(
        r#"
        INSERT INTO categories (name)
        VALUES ($1)
        RETURNING id, name, created_at, updated_at
        "#,
    )
    .bind(&name)
    .fetch_one(pool)
    .await
    .map_err(|e| match &e {
        sqlx::Error::Database(db) if db.code().as_deref() == Some("23505") => {
            AppError::Conflict(format!("Kategori '{name}' sudah ada"))
        }
        _ => AppError::Database(e),
    })?;

    record_activity_log(
        pool,
        "hpp",
        "Tambah",
        "Tambah Kategori Menu",
        &format!("Kategori baru: {name}"),
        0,
    )
    .await?;

    Ok(Json(CategoryResponse {
        success: true,
        data: CategoryDto {
            id: row.get("id"),
            name: row.get("name"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Rename an existing category.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/categories/{id}",
    tag = "Categories",
    params(("id" = Uuid, Path, description = "Category ID")),
    request_body = CategoryPayload,
    responses(
        (status = 200, description = "Category updated", body = CategoryResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_category(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<CategoryPayload>,
) -> Result<Json<CategoryResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::BadRequest(
            "Nama kategori wajib diisi".to_string(),
        ));
    }

    let row = sqlx::query(
        r#"
        UPDATE categories
        SET name = $1, updated_at = NOW()
        WHERE id = $2 AND deleted_at IS NULL
        RETURNING id, name, created_at, updated_at
        "#,
    )
    .bind(&name)
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Kategori tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "hpp",
        "Edit",
        "Edit Kategori Menu",
        &format!("Kategori diubah menjadi {name}"),
        0,
    )
    .await?;

    Ok(Json(CategoryResponse {
        success: true,
        data: CategoryDto {
            id: row.get("id"),
            name: row.get("name"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Soft-delete a category.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/categories/{id}",
    tag = "Categories",
    params(("id" = Uuid, Path, description = "Category ID")),
    responses(
        (status = 200, description = "Category deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_category(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE categories SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name = name.ok_or_else(|| AppError::NotFound("Kategori tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "hpp",
        "Hapus",
        "Hapus Kategori Menu",
        &format!("Kategori {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Kategori berhasil dihapus".to_string(),
    }))
}

// ==================== SUPPLIERS ====================

/// List active market suppliers with optional search filter.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/suppliers",
    tag = "Suppliers",
    params(MasterListQuery),
    responses(
        (status = 200, description = "Supplier list", body = SupplierListResponse)
    )
)]
pub async fn list_suppliers(
    State(state): State<AppState>,
    Query(query): Query<MasterListQuery>,
) -> Result<Json<SupplierListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM suppliers
        WHERE deleted_at IS NULL
          AND ($1::TEXT IS NULL OR name ILIKE $1 ESCAPE '\' OR market_location ILIKE $1 ESCAPE '\')
        "#,
    )
    .bind(&search)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT id, name, phone, market_location, notes, created_at, updated_at
        FROM suppliers
        WHERE deleted_at IS NULL
          AND ($1::TEXT IS NULL OR name ILIKE $1 ESCAPE '\' OR market_location ILIKE $1 ESCAPE '\')
        ORDER BY name ASC
        LIMIT $2 OFFSET $3
        "#,
    )
    .bind(&search)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| SupplierDto {
            id: r.get("id"),
            name: r.get("name"),
            phone: r.get("phone"),
            market_location: r.get("market_location"),
            notes: r.get("notes"),
            created_at: r.get("created_at"),
            updated_at: r.get("updated_at"),
        })
        .collect();

    Ok(Json(SupplierListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single supplier details.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/suppliers/{id}",
    tag = "Suppliers",
    params(("id" = Uuid, Path, description = "Supplier ID")),
    responses(
        (status = 200, description = "Supplier detail", body = SupplierResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_supplier(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<SupplierResponse>, AppError> {
    let pool = require_db(&state)?;
    let row = sqlx::query(
        "SELECT id, name, phone, market_location, notes, created_at, updated_at FROM suppliers WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Supplier tidak ditemukan".to_string()))?;

    Ok(Json(SupplierResponse {
        success: true,
        data: SupplierDto {
            id: row.get("id"),
            name: row.get("name"),
            phone: row.get("phone"),
            market_location: row.get("market_location"),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Create a new supplier.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/suppliers",
    tag = "Suppliers",
    request_body = SupplierPayload,
    responses(
        (status = 200, description = "Supplier created", body = SupplierResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_supplier(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<SupplierPayload>,
) -> Result<Json<SupplierResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::BadRequest(
            "Nama supplier wajib diisi".to_string(),
        ));
    }
    let phone = payload.phone.unwrap_or_default().trim().to_string();
    let market_location = payload
        .market_location
        .unwrap_or_default()
        .trim()
        .to_string();
    let notes = payload.notes.unwrap_or_default().trim().to_string();

    let row = sqlx::query(
        r#"
        INSERT INTO suppliers (name, phone, market_location, notes)
        VALUES ($1, $2, $3, $4)
        RETURNING id, name, phone, market_location, notes, created_at, updated_at
        "#,
    )
    .bind(&name)
    .bind(&phone)
    .bind(&market_location)
    .bind(&notes)
    .fetch_one(pool)
    .await
    .map_err(|e| match &e {
        sqlx::Error::Database(db) if db.code().as_deref() == Some("23505") => {
            AppError::Conflict(format!("Supplier '{name}' sudah ada"))
        }
        _ => AppError::Database(e),
    })?;

    record_activity_log(
        pool,
        "supplier",
        "Tambah",
        "Tambah Supplier",
        &format!("Supplier baru: {name} ({market_location})"),
        0,
    )
    .await?;

    Ok(Json(SupplierResponse {
        success: true,
        data: SupplierDto {
            id: row.get("id"),
            name: row.get("name"),
            phone: row.get("phone"),
            market_location: row.get("market_location"),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Update an existing supplier.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/suppliers/{id}",
    tag = "Suppliers",
    params(("id" = Uuid, Path, description = "Supplier ID")),
    request_body = UpdateSupplierPayload,
    responses(
        (status = 200, description = "Supplier updated", body = SupplierResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_supplier(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateSupplierPayload>,
) -> Result<Json<SupplierResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let existing = sqlx::query(
        "SELECT name, phone, market_location, notes FROM suppliers WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Supplier tidak ditemukan".to_string()))?;

    let name = payload
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.get("name"))
        .to_string();
    let phone = payload
        .phone
        .as_deref()
        .map(str::trim)
        .unwrap_or_else(|| existing.get("phone"))
        .to_string();
    let market_location = payload
        .market_location
        .as_deref()
        .map(str::trim)
        .unwrap_or_else(|| existing.get("market_location"))
        .to_string();
    let notes = payload
        .notes
        .as_deref()
        .map(str::trim)
        .unwrap_or_else(|| existing.get("notes"))
        .to_string();

    let row = sqlx::query(
        r#"
        UPDATE suppliers
        SET name = $1, phone = $2, market_location = $3, notes = $4, updated_at = NOW()
        WHERE id = $5 AND deleted_at IS NULL
        RETURNING id, name, phone, market_location, notes, created_at, updated_at
        "#,
    )
    .bind(&name)
    .bind(&phone)
    .bind(&market_location)
    .bind(&notes)
    .bind(id)
    .fetch_one(pool)
    .await?;

    record_activity_log(
        pool,
        "supplier",
        "Edit",
        "Edit Supplier",
        &format!("Data supplier {name} diperbarui"),
        0,
    )
    .await?;

    Ok(Json(SupplierResponse {
        success: true,
        data: SupplierDto {
            id: row.get("id"),
            name: row.get("name"),
            phone: row.get("phone"),
            market_location: row.get("market_location"),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        },
    }))
}

/// Soft-delete a supplier.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/suppliers/{id}",
    tag = "Suppliers",
    params(("id" = Uuid, Path, description = "Supplier ID")),
    responses(
        (status = 200, description = "Supplier deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_supplier(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE suppliers SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name = name.ok_or_else(|| AppError::NotFound("Supplier tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "supplier",
        "Hapus",
        "Hapus Supplier",
        &format!("Supplier {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Supplier berhasil dihapus".to_string(),
    }))
}

// ==================== INGREDIENTS & STOCK ====================

/// List active ingredients with optional search and lowStockOnly filters.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/ingredients",
    tag = "Ingredients",
    params(MasterListQuery),
    responses(
        (status = 200, description = "Ingredient list", body = IngredientListResponse)
    )
)]
pub async fn list_ingredients(
    State(state): State<AppState>,
    Query(query): Query<MasterListQuery>,
) -> Result<Json<IngredientListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());
    let low_stock_only = query.low_stock_only.unwrap_or(false);

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM ingredients i
        WHERE i.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR i.name ILIKE $1 ESCAPE '\')
          AND ($2 = FALSE OR i.current_stock <= i.min_threshold)
          AND ($3::UUID IS NULL OR i.supplier_id = $3)
        "#,
    )
    .bind(&search)
    .bind(low_stock_only)
    .bind(query.supplier_id)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT i.id, i.name, i.unit, i.current_stock, i.min_threshold,
               i.last_unit_price, i.previous_unit_price, i.supplier_id,
               s.name AS supplier_name, i.created_at, i.updated_at
        FROM ingredients i
        LEFT JOIN suppliers s ON s.id = i.supplier_id AND s.deleted_at IS NULL
        WHERE i.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR i.name ILIKE $1 ESCAPE '\')
          AND ($2 = FALSE OR i.current_stock <= i.min_threshold)
          AND ($3::UUID IS NULL OR i.supplier_id = $3)
        ORDER BY (i.current_stock <= i.min_threshold) DESC, i.name ASC
        LIMIT $4 OFFSET $5
        "#,
    )
    .bind(&search)
    .bind(low_stock_only)
    .bind(query.supplier_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows.iter().map(map_ingredient_row).collect();
    Ok(Json(IngredientListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single ingredient by ID.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/ingredients/{id}",
    tag = "Ingredients",
    params(("id" = Uuid, Path, description = "Ingredient ID")),
    responses(
        (status = 200, description = "Ingredient detail", body = IngredientResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_ingredient(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<IngredientResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_ingredient_by_id(pool, id).await?;
    Ok(Json(IngredientResponse {
        success: true,
        data,
    }))
}

/// Create a new ingredient.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/ingredients",
    tag = "Ingredients",
    request_body = CreateIngredientPayload,
    responses(
        (status = 200, description = "Ingredient created", body = IngredientResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_ingredient(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateIngredientPayload>,
) -> Result<Json<IngredientResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name = payload.name.trim().to_string();
    let unit = payload.unit.trim().to_string();
    if name.is_empty() || unit.is_empty() {
        return Err(AppError::BadRequest(
            "Nama bahan dan satuan wajib diisi".to_string(),
        ));
    }
    let current_stock = payload.current_stock.unwrap_or(0.0).max(0.0);
    let min_threshold = payload.min_threshold.unwrap_or(0.0).max(0.0);
    let last_unit_price = payload.last_unit_price.unwrap_or(0).max(0);

    let id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO ingredients (name, unit, current_stock, min_threshold, last_unit_price, previous_unit_price, supplier_id)
        VALUES ($1, $2, $3, $4, $5, $5, $6)
        RETURNING id
        "#,
    )
    .bind(&name)
    .bind(&unit)
    .bind(current_stock)
    .bind(min_threshold)
    .bind(last_unit_price)
    .bind(payload.supplier_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match &e {
        sqlx::Error::Database(db) if db.code().as_deref() == Some("23505") => {
            AppError::Conflict(format!("Bahan '{name}' sudah ada"))
        }
        _ => AppError::Database(e),
    })?;

    record_activity_log(
        pool,
        "stok",
        "Tambah",
        "Tambah Bahan Baku",
        &format!("{name} ({current_stock} {unit}, Rp{last_unit_price}/{unit})"),
        last_unit_price,
    )
    .await?;

    let data = fetch_ingredient_by_id(pool, id).await?;
    Ok(Json(IngredientResponse {
        success: true,
        data,
    }))
}

/// Update ingredient details, stock, threshold, or price.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/ingredients/{id}",
    tag = "Ingredients",
    params(("id" = Uuid, Path, description = "Ingredient ID")),
    request_body = UpdateIngredientPayload,
    responses(
        (status = 200, description = "Ingredient updated", body = IngredientResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_ingredient(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateIngredientPayload>,
) -> Result<Json<IngredientResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let current = fetch_ingredient_by_id(pool, id).await?;

    let name = payload
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.name)
        .to_string();
    let unit = payload
        .unit
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.unit)
        .to_string();
    let current_stock = payload
        .current_stock
        .unwrap_or(current.current_stock)
        .max(0.0);
    let min_threshold = payload
        .min_threshold
        .unwrap_or(current.min_threshold)
        .max(0.0);
    let new_price = payload
        .last_unit_price
        .unwrap_or(current.last_unit_price)
        .max(0);
    let previous_price = if new_price != current.last_unit_price {
        current.last_unit_price
    } else {
        current.previous_unit_price
    };
    let supplier_id = payload.supplier_id.or(current.supplier_id);

    sqlx::query(
        r#"
        UPDATE ingredients
        SET name = $1,
            unit = $2,
            current_stock = $3,
            min_threshold = $4,
            last_unit_price = $5,
            previous_unit_price = $6,
            supplier_id = $7,
            updated_at = NOW()
        WHERE id = $8 AND deleted_at IS NULL
        "#,
    )
    .bind(&name)
    .bind(&unit)
    .bind(current_stock)
    .bind(min_threshold)
    .bind(new_price)
    .bind(previous_price)
    .bind(supplier_id)
    .bind(id)
    .execute(pool)
    .await?;

    record_activity_log(
        pool,
        "stok",
        "Edit",
        "Update Stok & Bahan",
        &format!("{name}: stok {current_stock} {unit}, harga Rp{new_price}"),
        new_price,
    )
    .await?;

    let data = fetch_ingredient_by_id(pool, id).await?;
    Ok(Json(IngredientResponse {
        success: true,
        data,
    }))
}

/// Soft-delete an ingredient.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/ingredients/{id}",
    tag = "Ingredients",
    params(("id" = Uuid, Path, description = "Ingredient ID")),
    responses(
        (status = 200, description = "Ingredient deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_ingredient(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE ingredients SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name = name.ok_or_else(|| AppError::NotFound("Bahan tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "stok",
        "Hapus",
        "Hapus Bahan Baku",
        &format!("Bahan {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Bahan berhasil dihapus".to_string(),
    }))
}

// ==================== PRODUCTS & BOM HPP ====================

/// List active products with calculated BOM HPP and margin.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/products",
    tag = "Products",
    params(MasterListQuery),
    responses(
        (status = 200, description = "Product list with HPP & margin", body = ProductListResponse)
    )
)]
pub async fn list_products(
    State(state): State<AppState>,
    Query(query): Query<MasterListQuery>,
) -> Result<Json<ProductListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM products p
        WHERE p.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR p.name ILIKE $1 ESCAPE '\')
          AND ($2::UUID IS NULL OR p.category_id = $2)
        "#,
    )
    .bind(&search)
    .bind(query.category_id)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT p.id, p.name, p.category_id, c.name AS category_name,
               p.selling_price, p.unit, p.created_at, p.updated_at
        FROM products p
        LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
        WHERE p.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR p.name ILIKE $1 ESCAPE '\')
          AND ($2::UUID IS NULL OR p.category_id = $2)
        ORDER BY p.name ASC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(&search)
    .bind(query.category_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(hydrate_product(pool, row).await?);
    }

    Ok(Json(ProductListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single product with full BOM recipe, HPP, and margin.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/products/{id}",
    tag = "Products",
    params(("id" = Uuid, Path, description = "Product ID")),
    responses(
        (status = 200, description = "Product detail", body = ProductResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_product(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<ProductResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_product_by_id(pool, id).await?;
    Ok(Json(ProductResponse {
        success: true,
        data,
    }))
}

/// Create a product along with its BOM recipe items.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/products",
    tag = "Products",
    request_body = CreateProductPayload,
    responses(
        (status = 200, description = "Product created", body = ProductResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_product(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateProductPayload>,
) -> Result<Json<ProductResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name = payload.name.trim().to_string();
    if name.is_empty() || payload.selling_price < 0 {
        return Err(AppError::BadRequest(
            "Nama menu wajib diisi dan harga jual tidak boleh negatif".to_string(),
        ));
    }
    for item in &payload.recipes {
        if item.qty_per_unit <= 0.0 {
            return Err(AppError::BadRequest(
                "Qty resep harus lebih besar dari 0".to_string(),
            ));
        }
    }

    let unit = payload
        .unit
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("porsi")
        .to_string();

    let mut tx = pool.begin().await?;
    let product_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO products (name, category_id, selling_price, unit)
        VALUES ($1, $2, $3, $4)
        RETURNING id
        "#,
    )
    .bind(&name)
    .bind(payload.category_id)
    .bind(payload.selling_price)
    .bind(&unit)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match &e {
        sqlx::Error::Database(db) if db.code().as_deref() == Some("23505") => {
            AppError::Conflict(format!("Menu '{name}' sudah ada"))
        }
        _ => AppError::Database(e),
    })?;

    for item in &payload.recipes {
        sqlx::query(
            r#"
            INSERT INTO product_recipes (product_id, ingredient_id, qty_per_unit)
            VALUES ($1, $2, $3)
            ON CONFLICT (product_id, ingredient_id)
            DO UPDATE SET qty_per_unit = EXCLUDED.qty_per_unit
            "#,
        )
        .bind(product_id)
        .bind(item.ingredient_id)
        .bind(item.qty_per_unit)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    let data = fetch_product_by_id(pool, product_id).await?;
    record_activity_log(
        pool,
        "hpp",
        "Tambah",
        "Tambah Menu & Resep",
        &format!(
            "{} (jual Rp{}, HPP Rp{}, margin {:.1}%)",
            data.name, data.selling_price, data.hpp, data.margin_pct
        ),
        data.selling_price,
    )
    .await?;

    Ok(Json(ProductResponse {
        success: true,
        data,
    }))
}

/// Update product metadata and optionally replace BOM recipe items.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/products/{id}",
    tag = "Products",
    params(("id" = Uuid, Path, description = "Product ID")),
    request_body = UpdateProductPayload,
    responses(
        (status = 200, description = "Product updated", body = ProductResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_product(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateProductPayload>,
) -> Result<Json<ProductResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let current = fetch_product_by_id(pool, id).await?;
    let name = payload
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.name)
        .to_string();
    let selling_price = payload.selling_price.unwrap_or(current.selling_price);
    if selling_price < 0 {
        return Err(AppError::BadRequest(
            "Harga jual tidak boleh negatif".to_string(),
        ));
    }
    let unit = payload
        .unit
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.unit)
        .to_string();
    let category_id = payload.category_id.or(current.category_id);

    let mut tx = pool.begin().await?;
    sqlx::query(
        r#"
        UPDATE products
        SET name = $1, category_id = $2, selling_price = $3, unit = $4, updated_at = NOW()
        WHERE id = $5 AND deleted_at IS NULL
        "#,
    )
    .bind(&name)
    .bind(category_id)
    .bind(selling_price)
    .bind(&unit)
    .bind(id)
    .execute(&mut *tx)
    .await?;

    if let Some(recipes) = &payload.recipes {
        for item in recipes {
            if item.qty_per_unit <= 0.0 {
                return Err(AppError::BadRequest(
                    "Qty resep harus lebih besar dari 0".to_string(),
                ));
            }
        }
        sqlx::query("DELETE FROM product_recipes WHERE product_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        for item in recipes {
            sqlx::query(
                r#"
                INSERT INTO product_recipes (product_id, ingredient_id, qty_per_unit)
                VALUES ($1, $2, $3)
                ON CONFLICT (product_id, ingredient_id)
                DO UPDATE SET qty_per_unit = EXCLUDED.qty_per_unit
                "#,
            )
            .bind(id)
            .bind(item.ingredient_id)
            .bind(item.qty_per_unit)
            .execute(&mut *tx)
            .await?;
        }
    }
    tx.commit().await?;

    let data = fetch_product_by_id(pool, id).await?;
    record_activity_log(
        pool,
        "hpp",
        "Edit",
        "Update Menu & HPP",
        &format!(
            "{} (jual Rp{}, HPP Rp{}, margin {:.1}%)",
            data.name, data.selling_price, data.hpp, data.margin_pct
        ),
        data.selling_price,
    )
    .await?;

    Ok(Json(ProductResponse {
        success: true,
        data,
    }))
}

/// Soft-delete a product.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/products/{id}",
    tag = "Products",
    params(("id" = Uuid, Path, description = "Product ID")),
    responses(
        (status = 200, description = "Product deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_product(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE products SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name = name.ok_or_else(|| AppError::NotFound("Menu tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "hpp",
        "Hapus",
        "Hapus Menu",
        &format!("Menu {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Menu berhasil dihapus".to_string(),
    }))
}
