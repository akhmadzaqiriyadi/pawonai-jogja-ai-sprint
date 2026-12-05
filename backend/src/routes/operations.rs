use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, Query, State},
    http::HeaderMap,
};
use chrono::NaiveDate;
use sqlx::{PgPool, Postgres, Row, Transaction};
use uuid::Uuid;

use crate::{
    error::{AppError, ErrorResponse},
    models::{
        auth_store::MessageResponse,
        calc_total_pages, clamp_pagination,
        master::IngredientDto,
        operations::{
            CreateOrderPayload, CreatePurchasePayload, CreateSalePayload,
            CreateShoppingItemPayload, DashboardSummaryDto, DashboardSummaryResponse, OrderDto,
            OrderItemDto, OrderItemInput, OrderListQuery, OrderListResponse, OrderResponse,
            PurchaseDto, PurchaseItemDto, PurchaseItemInput, PurchaseListQuery,
            PurchaseListResponse, PurchaseResponse, SaleDto, SaleItemDto, SaleItemInput,
            SaleListQuery, SaleListResponse, SaleResponse, ShoppingItemDto, ShoppingItemResponse,
            ShoppingListQuery, ShoppingListResponse, UpdateOrderPayload, UpdatePurchasePayload,
            UpdateSalePayload, UpdateShoppingItemPayload,
        },
        sanitize_search_pattern,
    },
    routes::{
        auth::authenticate_user,
        master::map_ingredient_row,
        store::{build_demo_clock_dto, record_activity_log},
    },
    state::AppState,
};

const STORE_SINGLETON_ID: &str = "00000000-0000-0000-0000-000000000001";

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

// ==================== SHOPPING ITEMS ====================

async fn fetch_shopping_item_by_id(pool: &PgPool, id: Uuid) -> Result<ShoppingItemDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT sh.id, sh.name, sh.qty_amount, sh.unit, sh.estimated_cost,
               sh.supplier_id, s.name AS supplier_name, sh.is_checked, sh.notes,
               sh.created_at, sh.updated_at
        FROM shopping_items sh
        LEFT JOIN suppliers s ON s.id = sh.supplier_id AND s.deleted_at IS NULL
        WHERE sh.id = $1 AND sh.deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Item belanja tidak ditemukan".to_string()))?;

    Ok(ShoppingItemDto {
        id: row.get("id"),
        name: row.get("name"),
        qty_amount: row.get("qty_amount"),
        unit: row.get("unit"),
        estimated_cost: row.get("estimated_cost"),
        supplier_id: row.get("supplier_id"),
        supplier_name: row.get("supplier_name"),
        is_checked: row.get("is_checked"),
        notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

/// List active shopping list items with pagination and filters.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/shopping-items",
    tag = "Shopping",
    params(ShoppingListQuery),
    responses(
        (status = 200, description = "Shopping items list", body = ShoppingListResponse)
    )
)]
pub async fn list_shopping_items(
    State(state): State<AppState>,
    Query(query): Query<ShoppingListQuery>,
) -> Result<Json<ShoppingListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM shopping_items sh
        WHERE sh.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR sh.name ILIKE $1 ESCAPE '\' OR sh.notes ILIKE $1 ESCAPE '\')
          AND ($2::BOOLEAN IS NULL OR sh.is_checked = $2)
          AND ($3::UUID IS NULL OR sh.supplier_id = $3)
        "#,
    )
    .bind(&search)
    .bind(query.is_checked)
    .bind(query.supplier_id)
    .fetch_one(pool)
    .await?;

    let rows = sqlx::query(
        r#"
        SELECT sh.id, sh.name, sh.qty_amount, sh.unit, sh.estimated_cost,
               sh.supplier_id, s.name AS supplier_name, sh.is_checked, sh.notes,
               sh.created_at, sh.updated_at
        FROM shopping_items sh
        LEFT JOIN suppliers s ON s.id = sh.supplier_id AND s.deleted_at IS NULL
        WHERE sh.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR sh.name ILIKE $1 ESCAPE '\' OR sh.notes ILIKE $1 ESCAPE '\')
          AND ($2::BOOLEAN IS NULL OR sh.is_checked = $2)
          AND ($3::UUID IS NULL OR sh.supplier_id = $3)
        ORDER BY sh.is_checked ASC, sh.created_at DESC
        LIMIT $4 OFFSET $5
        "#,
    )
    .bind(&search)
    .bind(query.is_checked)
    .bind(query.supplier_id)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|row| ShoppingItemDto {
            id: row.get("id"),
            name: row.get("name"),
            qty_amount: row.get("qty_amount"),
            unit: row.get("unit"),
            estimated_cost: row.get("estimated_cost"),
            supplier_id: row.get("supplier_id"),
            supplier_name: row.get("supplier_name"),
            is_checked: row.get("is_checked"),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        })
        .collect();

    Ok(Json(ShoppingListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single shopping item.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/shopping-items/{id}",
    tag = "Shopping",
    params(("id" = Uuid, Path, description = "Shopping item ID")),
    responses(
        (status = 200, description = "Shopping item detail", body = ShoppingItemResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_shopping_item(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<ShoppingItemResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_shopping_item_by_id(pool, id).await?;
    Ok(Json(ShoppingItemResponse {
        success: true,
        data,
    }))
}

/// Create a shopping list item.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/shopping-items",
    tag = "Shopping",
    request_body = CreateShoppingItemPayload,
    responses(
        (status = 200, description = "Shopping item created", body = ShoppingItemResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_shopping_item(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateShoppingItemPayload>,
) -> Result<Json<ShoppingItemResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name = payload.name.trim().to_string();
    let unit = payload.unit.trim().to_string();
    if name.is_empty() || unit.is_empty() || payload.qty_amount <= 0.0 {
        return Err(AppError::BadRequest(
            "Nama, satuan, dan qty (> 0) wajib diisi".to_string(),
        ));
    }
    let estimated_cost = payload.estimated_cost.unwrap_or(0).max(0);
    let is_checked = payload.is_checked.unwrap_or(false);
    let notes = payload.notes.unwrap_or_default().trim().to_string();

    let id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO shopping_items (name, qty_amount, unit, estimated_cost, supplier_id, is_checked, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
        "#,
    )
    .bind(&name)
    .bind(payload.qty_amount)
    .bind(&unit)
    .bind(estimated_cost)
    .bind(payload.supplier_id)
    .bind(is_checked)
    .bind(&notes)
    .fetch_one(pool)
    .await?;

    record_activity_log(
        pool,
        "belanja",
        "Tambah",
        "Tambah Daftar Belanja",
        &format!(
            "{name} ({} {unit}, est. Rp{estimated_cost})",
            payload.qty_amount
        ),
        estimated_cost,
    )
    .await?;

    let data = fetch_shopping_item_by_id(pool, id).await?;
    Ok(Json(ShoppingItemResponse {
        success: true,
        data,
    }))
}

/// Update a shopping list item.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/shopping-items/{id}",
    tag = "Shopping",
    params(("id" = Uuid, Path, description = "Shopping item ID")),
    request_body = UpdateShoppingItemPayload,
    responses(
        (status = 200, description = "Shopping item updated", body = ShoppingItemResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_shopping_item(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateShoppingItemPayload>,
) -> Result<Json<ShoppingItemResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_shopping_item_by_id(pool, id).await?;

    let name = match payload.name.as_deref() {
        Some(raw) => {
            let t = raw.trim();
            if t.is_empty() {
                return Err(AppError::BadRequest("Nama tidak boleh kosong".to_string()));
            }
            t.to_string()
        }
        None => current.name,
    };
    let qty_amount = match payload.qty_amount {
        Some(q) if q <= 0.0 => {
            return Err(AppError::BadRequest("Qty harus lebih dari 0".to_string()));
        }
        Some(q) => q,
        None => current.qty_amount,
    };
    let unit = payload
        .unit
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.unit)
        .to_string();
    let estimated_cost = payload
        .estimated_cost
        .unwrap_or(current.estimated_cost)
        .max(0);
    let supplier_id = payload.supplier_id.or(current.supplier_id);
    let is_checked = payload.is_checked.unwrap_or(current.is_checked);
    let notes = payload
        .notes
        .as_deref()
        .map(str::trim)
        .unwrap_or(&current.notes)
        .to_string();

    sqlx::query(
        r#"
        UPDATE shopping_items
        SET name = $1, qty_amount = $2, unit = $3, estimated_cost = $4,
            supplier_id = $5, is_checked = $6, notes = $7, updated_at = NOW()
        WHERE id = $8 AND deleted_at IS NULL
        "#,
    )
    .bind(&name)
    .bind(qty_amount)
    .bind(&unit)
    .bind(estimated_cost)
    .bind(supplier_id)
    .bind(is_checked)
    .bind(&notes)
    .bind(id)
    .execute(pool)
    .await?;

    record_activity_log(
        pool,
        "belanja",
        "Edit",
        "Update Daftar Belanja",
        &format!("{name} ({qty_amount} {unit}, est. Rp{estimated_cost})"),
        estimated_cost,
    )
    .await?;

    let data = fetch_shopping_item_by_id(pool, id).await?;
    Ok(Json(ShoppingItemResponse {
        success: true,
        data,
    }))
}

/// Soft-delete a shopping item.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/shopping-items/{id}",
    tag = "Shopping",
    params(("id" = Uuid, Path, description = "Shopping item ID")),
    responses(
        (status = 200, description = "Shopping item deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_shopping_item(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE shopping_items SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name =
        name.ok_or_else(|| AppError::NotFound("Item belanja tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "belanja",
        "Hapus",
        "Hapus Daftar Belanja",
        &format!("Item {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Item belanja berhasil dihapus".to_string(),
    }))
}

// ==================== PURCHASES (KULAKAN) ====================

async fn fetch_purchase_by_id(pool: &PgPool, id: Uuid) -> Result<PurchaseDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT id, source_type, raw_transcript, total_spent, created_at, updated_at
        FROM purchases
        WHERE id = $1 AND deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Nota belanja tidak ditemukan".to_string()))?;

    let item_rows = sqlx::query(
        r#"
        SELECT pi.id, pi.ingredient_id, i.name AS ingredient_name, i.unit,
               pi.qty, pi.unit_price, pi.previous_unit_price, pi.price_delta_pct
        FROM purchase_items pi
        JOIN ingredients i ON i.id = pi.ingredient_id
        WHERE pi.purchase_id = $1
        ORDER BY i.name ASC
        "#,
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let items = item_rows
        .into_iter()
        .map(|r| PurchaseItemDto {
            id: r.get("id"),
            ingredient_id: r.get("ingredient_id"),
            ingredient_name: r.get("ingredient_name"),
            unit: r.get("unit"),
            qty: r.get("qty"),
            unit_price: r.get("unit_price"),
            previous_unit_price: r.get("previous_unit_price"),
            price_delta_pct: r.get("price_delta_pct"),
        })
        .collect();

    Ok(PurchaseDto {
        id: row.get("id"),
        source_type: row.get("source_type"),
        raw_transcript: row.get("raw_transcript"),
        total_spent: row.get("total_spent"),
        items,
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

fn validate_purchase_items(items: &[PurchaseItemInput]) -> Result<(), AppError> {
    if items.is_empty() {
        return Err(AppError::BadRequest(
            "Minimal 1 item bahan wajib diisi".to_string(),
        ));
    }
    for item in items {
        if item.qty <= 0.0 || item.unit_price < 0 {
            return Err(AppError::BadRequest(
                "Qty harus > 0 dan harga satuan tidak boleh negatif".to_string(),
            ));
        }
    }
    Ok(())
}

/// List recorded purchases with pagination, search, and sourceType filter.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/purchases",
    tag = "Purchases",
    params(PurchaseListQuery),
    responses(
        (status = 200, description = "Purchase history", body = PurchaseListResponse)
    )
)]
pub async fn list_purchases(
    State(state): State<AppState>,
    Query(query): Query<PurchaseListQuery>,
) -> Result<Json<PurchaseListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());
    let source_type = query
        .source_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(str::to_lowercase);

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM purchases p
        WHERE p.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR p.source_type = $1)
          AND ($2::TEXT IS NULL OR p.raw_transcript ILIKE $2 ESCAPE '\')
        "#,
    )
    .bind(&source_type)
    .bind(&search)
    .fetch_one(pool)
    .await?;

    let ids: Vec<Uuid> = sqlx::query_scalar(
        r#"
        SELECT p.id
        FROM purchases p
        WHERE p.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR p.source_type = $1)
          AND ($2::TEXT IS NULL OR p.raw_transcript ILIKE $2 ESCAPE '\')
        ORDER BY p.created_at DESC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(&source_type)
    .bind(&search)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let mut items = Vec::with_capacity(ids.len());
    for id in ids {
        items.push(fetch_purchase_by_id(pool, id).await?);
    }

    Ok(Json(PurchaseListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single purchase detail.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/purchases/{id}",
    tag = "Purchases",
    params(("id" = Uuid, Path, description = "Purchase ID")),
    responses(
        (status = 200, description = "Purchase detail", body = PurchaseResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_purchase(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<PurchaseResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_purchase_by_id(pool, id).await?;
    Ok(Json(PurchaseResponse {
        success: true,
        data,
    }))
}

/// Record a purchase (kulakan), increasing ingredient stocks and updating last unit prices.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/purchases",
    tag = "Purchases",
    request_body = CreatePurchasePayload,
    responses(
        (status = 200, description = "Purchase recorded", body = PurchaseResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_purchase(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreatePurchasePayload>,
) -> Result<Json<PurchaseResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    validate_purchase_items(&payload.items)?;

    let source_type = match payload.source_type.as_deref() {
        Some("receipt_photo") => "receipt_photo",
        Some("voice_note") => "voice_note",
        _ => "manual",
    };
    let raw_transcript = payload
        .raw_transcript
        .unwrap_or_default()
        .trim()
        .to_string();

    let mut tx = pool.begin().await?;
    let purchase_id: Uuid = sqlx::query_scalar(
        "INSERT INTO purchases (source_type, raw_transcript, total_spent) VALUES ($1, $2, 0) RETURNING id",
    )
    .bind(source_type)
    .bind(&raw_transcript)
    .fetch_one(&mut *tx)
    .await?;

    let mut total_spent: i64 = 0;
    for item in &payload.items {
        let prev_price: i64 = sqlx::query_scalar(
            "SELECT last_unit_price FROM ingredients WHERE id = $1 AND deleted_at IS NULL",
        )
        .bind(item.ingredient_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::BadRequest("Bahan tidak ditemukan".to_string()))?;

        let delta_pct = if prev_price > 0 {
            (((item.unit_price - prev_price) as f64 / prev_price as f64) * 10000.0).round() / 100.0
        } else {
            0.0
        };

        let line_total = (item.qty * item.unit_price as f64).round() as i64;
        total_spent += line_total;

        sqlx::query(
            r#"
            INSERT INTO purchase_items (purchase_id, ingredient_id, qty, unit_price, previous_unit_price, price_delta_pct)
            VALUES ($1, $2, $3, $4, $5, $6)
            "#,
        )
        .bind(purchase_id)
        .bind(item.ingredient_id)
        .bind(item.qty)
        .bind(item.unit_price)
        .bind(prev_price)
        .bind(delta_pct)
        .execute(&mut *tx)
        .await?;

        sqlx::query(
            r#"
            UPDATE ingredients
            SET current_stock = current_stock + $1,
                previous_unit_price = last_unit_price,
                last_unit_price = $2,
                updated_at = NOW()
            WHERE id = $3
            "#,
        )
        .bind(item.qty)
        .bind(item.unit_price)
        .bind(item.ingredient_id)
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query("UPDATE purchases SET total_spent = $1, updated_at = NOW() WHERE id = $2")
        .bind(total_spent)
        .bind(purchase_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    let data = fetch_purchase_by_id(pool, purchase_id).await?;
    record_activity_log(
        pool,
        "belanja",
        "Tambah",
        "Catat Kulakan",
        &format!("Kulakan {} bahan total Rp{total_spent}", data.items.len()),
        total_spent,
    )
    .await?;

    Ok(Json(PurchaseResponse {
        success: true,
        data,
    }))
}

/// Update a purchase and reconcile ingredient stock deltas (new_qty - old_qty).
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/purchases/{id}",
    tag = "Purchases",
    params(("id" = Uuid, Path, description = "Purchase ID")),
    request_body = UpdatePurchasePayload,
    responses(
        (status = 200, description = "Purchase updated & stock reconciled", body = PurchaseResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_purchase(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdatePurchasePayload>,
) -> Result<Json<PurchaseResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_purchase_by_id(pool, id).await?;

    let raw_transcript = payload
        .raw_transcript
        .as_deref()
        .map(str::trim)
        .unwrap_or(&current.raw_transcript)
        .to_string();

    let mut tx = pool.begin().await?;

    if let Some(new_items) = &payload.items {
        validate_purchase_items(new_items)?;

        let mut old_qty_map: HashMap<Uuid, (f64, i64)> = HashMap::new();
        for item in &current.items {
            old_qty_map
                .entry(item.ingredient_id)
                .and_modify(|e| e.0 += item.qty)
                .or_insert((item.qty, item.previous_unit_price));
        }

        // Reverse old stock quantities first
        for (ing_id, (old_qty, _)) in &old_qty_map {
            sqlx::query(
                "UPDATE ingredients SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() WHERE id = $2",
            )
            .bind(*old_qty)
            .bind(*ing_id)
            .execute(&mut *tx)
            .await?;
        }

        sqlx::query("DELETE FROM purchase_items WHERE purchase_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        let mut total_spent: i64 = 0;
        for item in new_items {
            let current_ing_price: i64 = sqlx::query_scalar(
                "SELECT last_unit_price FROM ingredients WHERE id = $1 AND deleted_at IS NULL",
            )
            .bind(item.ingredient_id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| AppError::BadRequest("Bahan tidak ditemukan".to_string()))?;

            let baseline_prev = old_qty_map
                .get(&item.ingredient_id)
                .map(|v| v.1)
                .unwrap_or(current_ing_price);

            let delta_pct = if baseline_prev > 0 {
                (((item.unit_price - baseline_prev) as f64 / baseline_prev as f64) * 10000.0)
                    .round()
                    / 100.0
            } else {
                0.0
            };

            total_spent += (item.qty * item.unit_price as f64).round() as i64;

            sqlx::query(
                r#"
                INSERT INTO purchase_items (purchase_id, ingredient_id, qty, unit_price, previous_unit_price, price_delta_pct)
                VALUES ($1, $2, $3, $4, $5, $6)
                "#,
            )
            .bind(id)
            .bind(item.ingredient_id)
            .bind(item.qty)
            .bind(item.unit_price)
            .bind(baseline_prev)
            .bind(delta_pct)
            .execute(&mut *tx)
            .await?;

            sqlx::query(
                r#"
                UPDATE ingredients
                SET current_stock = current_stock + $1,
                    last_unit_price = $2,
                    updated_at = NOW()
                WHERE id = $3
                "#,
            )
            .bind(item.qty)
            .bind(item.unit_price)
            .bind(item.ingredient_id)
            .execute(&mut *tx)
            .await?;
        }

        sqlx::query(
            "UPDATE purchases SET raw_transcript = $1, total_spent = $2, updated_at = NOW() WHERE id = $3",
        )
        .bind(&raw_transcript)
        .bind(total_spent)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query("UPDATE purchases SET raw_transcript = $1, updated_at = NOW() WHERE id = $2")
            .bind(&raw_transcript)
            .bind(id)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;
    let data = fetch_purchase_by_id(pool, id).await?;

    record_activity_log(
        pool,
        "belanja",
        "Edit",
        "Koreksi Nota Belanja",
        &format!("Nota diperbarui (total Rp{})", data.total_spent),
        data.total_spent,
    )
    .await?;

    Ok(Json(PurchaseResponse {
        success: true,
        data,
    }))
}

/// Soft-delete a purchase and reverse its added ingredient stock.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/purchases/{id}",
    tag = "Purchases",
    params(("id" = Uuid, Path, description = "Purchase ID")),
    responses(
        (status = 200, description = "Purchase deleted & stock reversed", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_purchase(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_purchase_by_id(pool, id).await?;

    let mut tx = pool.begin().await?;
    for item in &current.items {
        sqlx::query(
            "UPDATE ingredients SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() WHERE id = $2",
        )
        .bind(item.qty)
        .bind(item.ingredient_id)
        .execute(&mut *tx)
        .await?;
    }
    sqlx::query("UPDATE purchases SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    record_activity_log(
        pool,
        "belanja",
        "Hapus",
        "Hapus Nota Belanja",
        &format!(
            "Nota senilai Rp{} dihapus & stok direkonsiliasi",
            current.total_spent
        ),
        current.total_spent,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Nota belanja berhasil dihapus".to_string(),
    }))
}

// ==================== ORDERS (PESANAN MASUK) ====================

async fn fetch_order_by_id(pool: &PgPool, id: Uuid) -> Result<OrderDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT id, customer_name, raw_text, total_amount, status, created_at, updated_at
        FROM orders
        WHERE id = $1 AND deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Pesanan tidak ditemukan".to_string()))?;

    let item_rows = sqlx::query(
        r#"
        SELECT oi.id, oi.product_id, p.name AS product_name, p.unit, oi.qty, oi.subtotal
        FROM order_items oi
        JOIN products p ON p.id = oi.product_id
        WHERE oi.order_id = $1
        ORDER BY p.name ASC
        "#,
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let items = item_rows
        .into_iter()
        .map(|r| OrderItemDto {
            id: r.get("id"),
            product_id: r.get("product_id"),
            product_name: r.get("product_name"),
            unit: r.get("unit"),
            qty: r.get("qty"),
            subtotal: r.get("subtotal"),
        })
        .collect();

    Ok(OrderDto {
        id: row.get("id"),
        customer_name: row.get("customer_name"),
        raw_text: row.get("raw_text"),
        total_amount: row.get("total_amount"),
        status: row.get("status"),
        items,
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

async fn insert_order_items(
    tx: &mut Transaction<'_, Postgres>,
    order_id: Uuid,
    items: &[OrderItemInput],
) -> Result<i64, AppError> {
    if items.is_empty() {
        return Err(AppError::BadRequest(
            "Minimal 1 menu wajib dipilih".to_string(),
        ));
    }
    let mut total_amount: i64 = 0;
    for item in items {
        if item.qty <= 0.0 {
            return Err(AppError::BadRequest("Qty menu harus > 0".to_string()));
        }
        let price: i64 = sqlx::query_scalar(
            "SELECT selling_price FROM products WHERE id = $1 AND deleted_at IS NULL",
        )
        .bind(item.product_id)
        .fetch_optional(&mut **tx)
        .await?
        .ok_or_else(|| AppError::BadRequest("Menu tidak ditemukan".to_string()))?;

        let subtotal = (item.qty * price as f64).round() as i64;
        total_amount += subtotal;

        sqlx::query(
            "INSERT INTO order_items (order_id, product_id, qty, subtotal) VALUES ($1, $2, $3, $4)",
        )
        .bind(order_id)
        .bind(item.product_id)
        .bind(item.qty)
        .bind(subtotal)
        .execute(&mut **tx)
        .await?;
    }
    Ok(total_amount)
}

/// List incoming orders with pagination, search, and status filter.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/orders",
    tag = "Orders",
    params(OrderListQuery),
    responses(
        (status = 200, description = "Order list", body = OrderListResponse)
    )
)]
pub async fn list_orders(
    State(state): State<AppState>,
    Query(query): Query<OrderListQuery>,
) -> Result<Json<OrderListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());
    let status = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(str::to_lowercase);

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM orders o
        WHERE o.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR o.status = $1)
          AND ($2::TEXT IS NULL OR o.customer_name ILIKE $2 ESCAPE '\' OR o.raw_text ILIKE $2 ESCAPE '\')
        "#,
    )
    .bind(&status)
    .bind(&search)
    .fetch_one(pool)
    .await?;

    let ids: Vec<Uuid> = sqlx::query_scalar(
        r#"
        SELECT o.id
        FROM orders o
        WHERE o.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR o.status = $1)
          AND ($2::TEXT IS NULL OR o.customer_name ILIKE $2 ESCAPE '\' OR o.raw_text ILIKE $2 ESCAPE '\')
        ORDER BY o.created_at DESC
        LIMIT $3 OFFSET $4
        "#,
    )
    .bind(&status)
    .bind(&search)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let mut items = Vec::with_capacity(ids.len());
    for id in ids {
        items.push(fetch_order_by_id(pool, id).await?);
    }

    Ok(Json(OrderListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single order.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/orders/{id}",
    tag = "Orders",
    params(("id" = Uuid, Path, description = "Order ID")),
    responses(
        (status = 200, description = "Order detail", body = OrderResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_order(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<OrderResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_order_by_id(pool, id).await?;
    Ok(Json(OrderResponse {
        success: true,
        data,
    }))
}

/// Create an incoming order.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/orders",
    tag = "Orders",
    request_body = CreateOrderPayload,
    responses(
        (status = 200, description = "Order created", body = OrderResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateOrderPayload>,
) -> Result<Json<OrderResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let customer_name = payload.customer_name.trim().to_string();
    if customer_name.is_empty() {
        return Err(AppError::BadRequest("Nama pemesan wajib diisi".to_string()));
    }
    let status = match payload.status.as_deref() {
        Some("confirmed") => "confirmed",
        Some("completed") => "completed",
        _ => "pending",
    };
    let raw_text = payload.raw_text.unwrap_or_default().trim().to_string();

    let mut tx = pool.begin().await?;
    let order_id: Uuid = sqlx::query_scalar(
        "INSERT INTO orders (customer_name, raw_text, total_amount, status) VALUES ($1, $2, 0, $3) RETURNING id",
    )
    .bind(&customer_name)
    .bind(&raw_text)
    .bind(status)
    .fetch_one(&mut *tx)
    .await?;

    let total_amount = insert_order_items(&mut tx, order_id, &payload.items).await?;
    sqlx::query("UPDATE orders SET total_amount = $1, updated_at = NOW() WHERE id = $2")
        .bind(total_amount)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    let data = fetch_order_by_id(pool, order_id).await?;
    record_activity_log(
        pool,
        "kasir",
        "Tambah",
        "Pesanan Baru",
        &format!("Order dari {customer_name} total Rp{total_amount}"),
        total_amount,
    )
    .await?;

    Ok(Json(OrderResponse {
        success: true,
        data,
    }))
}

/// Update an incoming order.
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/orders/{id}",
    tag = "Orders",
    params(("id" = Uuid, Path, description = "Order ID")),
    request_body = UpdateOrderPayload,
    responses(
        (status = 200, description = "Order updated", body = OrderResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateOrderPayload>,
) -> Result<Json<OrderResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_order_by_id(pool, id).await?;

    let customer_name = payload
        .customer_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&current.customer_name)
        .to_string();
    let raw_text = payload
        .raw_text
        .as_deref()
        .map(str::trim)
        .unwrap_or(&current.raw_text)
        .to_string();
    let status = match payload.status.as_deref() {
        Some("pending") => "pending",
        Some("confirmed") => "confirmed",
        Some("completed") => "completed",
        Some(other) => {
            return Err(AppError::BadRequest(format!(
                "Status order tidak valid: {other}"
            )));
        }
        None => current.status.as_str(),
    };

    let mut tx = pool.begin().await?;
    let total_amount = if let Some(items) = &payload.items {
        sqlx::query("DELETE FROM order_items WHERE order_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        insert_order_items(&mut tx, id, items).await?
    } else {
        current.total_amount
    };

    sqlx::query(
        r#"
        UPDATE orders
        SET customer_name = $1, raw_text = $2, status = $3, total_amount = $4, updated_at = NOW()
        WHERE id = $5 AND deleted_at IS NULL
        "#,
    )
    .bind(&customer_name)
    .bind(&raw_text)
    .bind(status)
    .bind(total_amount)
    .bind(id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let data = fetch_order_by_id(pool, id).await?;
    record_activity_log(
        pool,
        "kasir",
        "Edit",
        "Update Pesanan",
        &format!("Order {customer_name} ({status}, Rp{total_amount})"),
        total_amount,
    )
    .await?;

    Ok(Json(OrderResponse {
        success: true,
        data,
    }))
}

/// Soft-delete an order.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/orders/{id}",
    tag = "Orders",
    params(("id" = Uuid, Path, description = "Order ID")),
    responses(
        (status = 200, description = "Order deleted", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;

    let name: Option<String> = sqlx::query_scalar(
        "UPDATE orders SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING customer_name",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    let name = name.ok_or_else(|| AppError::NotFound("Pesanan tidak ditemukan".to_string()))?;

    record_activity_log(
        pool,
        "kasir",
        "Hapus",
        "Hapus Pesanan",
        &format!("Pesanan {name} dihapus"),
        0,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Pesanan berhasil dihapus".to_string(),
    }))
}

// ==================== SALES (KASIR POS + BOM RECONCILIATION) ====================

async fn compute_ingredient_needs(
    tx: &mut Transaction<'_, Postgres>,
    items: &[SaleItemInput],
) -> Result<HashMap<Uuid, f64>, AppError> {
    let mut needs: HashMap<Uuid, f64> = HashMap::new();
    for item in items {
        let rows = sqlx::query(
            "SELECT ingredient_id, qty_per_unit FROM product_recipes WHERE product_id = $1",
        )
        .bind(item.product_id)
        .fetch_all(&mut **tx)
        .await?;

        for row in rows {
            let ing_id: Uuid = row.get("ingredient_id");
            let qty_per_unit: f64 = row.get("qty_per_unit");
            *needs.entry(ing_id).or_insert(0.0) += item.qty * qty_per_unit;
        }
    }
    Ok(needs)
}

async fn fetch_sale_by_id(pool: &PgPool, id: Uuid) -> Result<SaleDto, AppError> {
    let row = sqlx::query(
        r#"
        SELECT id, note, total_revenue, total_hpp, total_profit, created_at, updated_at
        FROM sales
        WHERE id = $1 AND deleted_at IS NULL
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Transaksi kasir tidak ditemukan".to_string()))?;

    let item_rows = sqlx::query(
        r#"
        SELECT si.id, si.product_id, p.name AS product_name, p.unit,
               si.qty, si.unit_price, si.unit_hpp,
               si.subtotal_revenue, si.subtotal_hpp, si.subtotal_profit
        FROM sale_items si
        JOIN products p ON p.id = si.product_id
        WHERE si.sale_id = $1
        ORDER BY p.name ASC
        "#,
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let items = item_rows
        .into_iter()
        .map(|r| SaleItemDto {
            id: r.get("id"),
            product_id: r.get("product_id"),
            product_name: r.get("product_name"),
            unit: r.get("unit"),
            qty: r.get("qty"),
            unit_price: r.get("unit_price"),
            unit_hpp: r.get("unit_hpp"),
            subtotal_revenue: r.get("subtotal_revenue"),
            subtotal_hpp: r.get("subtotal_hpp"),
            subtotal_profit: r.get("subtotal_profit"),
        })
        .collect();

    Ok(SaleDto {
        id: row.get("id"),
        note: row.get("note"),
        total_revenue: row.get("total_revenue"),
        total_hpp: row.get("total_hpp"),
        total_profit: row.get("total_profit"),
        items,
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

async fn insert_sale_items(
    tx: &mut Transaction<'_, Postgres>,
    sale_id: Uuid,
    items: &[SaleItemInput],
) -> Result<(i64, i64, i64), AppError> {
    if items.is_empty() {
        return Err(AppError::BadRequest(
            "Minimal 1 menu wajib dipilih".to_string(),
        ));
    }

    let mut total_revenue: i64 = 0;
    let mut total_hpp: i64 = 0;

    for item in items {
        if item.qty <= 0.0 {
            return Err(AppError::BadRequest("Qty menu harus > 0".to_string()));
        }

        let unit_price: i64 = sqlx::query_scalar(
            "SELECT selling_price FROM products WHERE id = $1 AND deleted_at IS NULL",
        )
        .bind(item.product_id)
        .fetch_optional(&mut **tx)
        .await?
        .ok_or_else(|| AppError::BadRequest("Menu tidak ditemukan".to_string()))?;

        let recipe_rows = sqlx::query(
            r#"
            SELECT r.qty_per_unit, i.last_unit_price
            FROM product_recipes r
            JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
            WHERE r.product_id = $1
            "#,
        )
        .bind(item.product_id)
        .fetch_all(&mut **tx)
        .await?;

        let unit_hpp: i64 = recipe_rows
            .into_iter()
            .map(|r| {
                let qty_per_unit: f64 = r.get("qty_per_unit");
                let price: i64 = r.get("last_unit_price");
                (qty_per_unit * price as f64).round() as i64
            })
            .sum();

        let subtotal_revenue = (item.qty * unit_price as f64).round() as i64;
        let subtotal_hpp = (item.qty * unit_hpp as f64).round() as i64;
        let subtotal_profit = subtotal_revenue - subtotal_hpp;

        total_revenue += subtotal_revenue;
        total_hpp += subtotal_hpp;

        sqlx::query(
            r#"
            INSERT INTO sale_items (sale_id, product_id, qty, unit_price, unit_hpp, subtotal_revenue, subtotal_hpp, subtotal_profit)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            "#,
        )
        .bind(sale_id)
        .bind(item.product_id)
        .bind(item.qty)
        .bind(unit_price)
        .bind(unit_hpp)
        .bind(subtotal_revenue)
        .bind(subtotal_hpp)
        .bind(subtotal_profit)
        .execute(&mut **tx)
        .await?;
    }

    Ok((total_revenue, total_hpp, total_revenue - total_hpp))
}

fn parse_optional_date(
    raw: Option<&str>,
    end_of_day: bool,
) -> Result<Option<chrono::DateTime<chrono::Utc>>, AppError> {
    let Some(s) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };
    let date = NaiveDate::parse_from_str(s, "%Y-%m-%d").map_err(|_| {
        AppError::BadRequest(format!("Format tanggal harus YYYY-MM-DD (input: {s})"))
    })?;
    let dt = if end_of_day {
        date.and_hms_opt(23, 59, 59).expect("valid eod")
    } else {
        date.and_hms_opt(0, 0, 0).expect("valid bod")
    };
    Ok(Some(chrono::DateTime::from_naive_utc_and_offset(
        dt,
        chrono::Utc,
    )))
}

/// List recorded POS sales with pagination, search, and YYYY-MM-DD date range filters.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/sales",
    tag = "Sales",
    params(SaleListQuery),
    responses(
        (status = 200, description = "POS sales history", body = SaleListResponse),
        (status = 400, description = "Invalid date filter", body = ErrorResponse)
    )
)]
pub async fn list_sales(
    State(state): State<AppState>,
    Query(query): Query<SaleListQuery>,
) -> Result<Json<SaleListResponse>, AppError> {
    let pool = require_db(&state)?;
    let (page, limit, offset) = clamp_pagination(query.page, query.limit);
    let search = sanitize_search_pattern(query.search.as_deref());
    let start_dt = parse_optional_date(query.start_date.as_deref(), false)?;
    let end_dt = parse_optional_date(query.end_date.as_deref(), true)?;

    let total: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM sales s
        WHERE s.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR s.note ILIKE $1 ESCAPE '\')
          AND ($2::TIMESTAMPTZ IS NULL OR s.created_at >= $2)
          AND ($3::TIMESTAMPTZ IS NULL OR s.created_at <= $3)
        "#,
    )
    .bind(&search)
    .bind(start_dt)
    .bind(end_dt)
    .fetch_one(pool)
    .await?;

    let ids: Vec<Uuid> = sqlx::query_scalar(
        r#"
        SELECT s.id
        FROM sales s
        WHERE s.deleted_at IS NULL
          AND ($1::TEXT IS NULL OR s.note ILIKE $1 ESCAPE '\')
          AND ($2::TIMESTAMPTZ IS NULL OR s.created_at >= $2)
          AND ($3::TIMESTAMPTZ IS NULL OR s.created_at <= $3)
        ORDER BY s.created_at DESC
        LIMIT $4 OFFSET $5
        "#,
    )
    .bind(&search)
    .bind(start_dt)
    .bind(end_dt)
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let mut items = Vec::with_capacity(ids.len());
    for id in ids {
        items.push(fetch_sale_by_id(pool, id).await?);
    }

    Ok(Json(SaleListResponse {
        success: true,
        items,
        total,
        page,
        limit,
        total_pages: calc_total_pages(total, limit),
    }))
}

/// Get single sale detail.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/sales/{id}",
    tag = "Sales",
    params(("id" = Uuid, Path, description = "Sale ID")),
    responses(
        (status = 200, description = "Sale detail", body = SaleResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn get_sale(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<SaleResponse>, AppError> {
    let pool = require_db(&state)?;
    let data = fetch_sale_by_id(pool, id).await?;
    Ok(Json(SaleResponse {
        success: true,
        data,
    }))
}

/// Record a POS sale and automatically deduct ingredient stocks based on BOM recipes.
#[utoipa::path(
    post,
    path = "/api/v1/pawon/sales",
    tag = "Sales",
    request_body = CreateSalePayload,
    responses(
        (status = 200, description = "Sale recorded & BOM stock deducted", body = SaleResponse),
        (status = 400, description = "Invalid input", body = ErrorResponse),
        (status = 401, description = "Unauthorized", body = ErrorResponse)
    )
)]
pub async fn create_sale(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateSalePayload>,
) -> Result<Json<SaleResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let note = payload.note.unwrap_or_default().trim().to_string();

    let mut tx = pool.begin().await?;
    let sale_id: Uuid = sqlx::query_scalar(
        "INSERT INTO sales (note, total_revenue, total_hpp, total_profit) VALUES ($1, 0, 0, 0) RETURNING id",
    )
    .bind(&note)
    .fetch_one(&mut *tx)
    .await?;

    let (total_revenue, total_hpp, total_profit) =
        insert_sale_items(&mut tx, sale_id, &payload.items).await?;

    let needs = compute_ingredient_needs(&mut tx, &payload.items).await?;
    for (ing_id, qty_needed) in needs {
        sqlx::query(
            "UPDATE ingredients SET current_stock = GREATEST(0, current_stock - $1), updated_at = NOW() WHERE id = $2",
        )
        .bind(qty_needed)
        .bind(ing_id)
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query(
        "UPDATE sales SET total_revenue = $1, total_hpp = $2, total_profit = $3, updated_at = NOW() WHERE id = $4",
    )
    .bind(total_revenue)
    .bind(total_hpp)
    .bind(total_profit)
    .bind(sale_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    let data = fetch_sale_by_id(pool, sale_id).await?;

    record_activity_log(
        pool,
        "kasir",
        "Transaksi",
        "Penjualan Kasir",
        &format!("Omzet Rp{total_revenue} (laba Rp{total_profit})"),
        total_revenue,
    )
    .await?;

    Ok(Json(SaleResponse {
        success: true,
        data,
    }))
}

/// Update a POS sale and reconcile BOM ingredient stock delta (old_need - new_need).
#[utoipa::path(
    patch,
    path = "/api/v1/pawon/sales/{id}",
    tag = "Sales",
    params(("id" = Uuid, Path, description = "Sale ID")),
    request_body = UpdateSalePayload,
    responses(
        (status = 200, description = "Sale updated & stock reconciled", body = SaleResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn update_sale(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateSalePayload>,
) -> Result<Json<SaleResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_sale_by_id(pool, id).await?;

    let note = payload
        .note
        .as_deref()
        .map(str::trim)
        .unwrap_or(&current.note)
        .to_string();

    let mut tx = pool.begin().await?;

    if let Some(new_items) = &payload.items {
        let old_inputs: Vec<SaleItemInput> = current
            .items
            .iter()
            .map(|i| SaleItemInput {
                product_id: i.product_id,
                qty: i.qty,
            })
            .collect();

        let old_needs = compute_ingredient_needs(&mut tx, &old_inputs).await?;
        let new_needs = compute_ingredient_needs(&mut tx, new_items).await?;

        sqlx::query("DELETE FROM sale_items WHERE sale_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;

        let (total_revenue, total_hpp, total_profit) =
            insert_sale_items(&mut tx, id, new_items).await?;

        // Apply delta = old_need - new_need (positive restores stock, negative deducts extra)
        let mut all_ing_ids: Vec<Uuid> = old_needs.keys().copied().collect();
        for k in new_needs.keys() {
            if !old_needs.contains_key(k) {
                all_ing_ids.push(*k);
            }
        }
        for ing_id in all_ing_ids {
            let old_q = old_needs.get(&ing_id).copied().unwrap_or(0.0);
            let new_q = new_needs.get(&ing_id).copied().unwrap_or(0.0);
            let delta = old_q - new_q;
            if delta.abs() > 1e-9 {
                sqlx::query(
                    "UPDATE ingredients SET current_stock = GREATEST(0, current_stock + $1), updated_at = NOW() WHERE id = $2",
                )
                .bind(delta)
                .bind(ing_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        sqlx::query(
            "UPDATE sales SET note = $1, total_revenue = $2, total_hpp = $3, total_profit = $4, updated_at = NOW() WHERE id = $5",
        )
        .bind(&note)
        .bind(total_revenue)
        .bind(total_hpp)
        .bind(total_profit)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query("UPDATE sales SET note = $1, updated_at = NOW() WHERE id = $2")
            .bind(&note)
            .bind(id)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;
    let data = fetch_sale_by_id(pool, id).await?;

    record_activity_log(
        pool,
        "kasir",
        "Edit",
        "Koreksi Transaksi Kasir",
        &format!(
            "Transaksi diperbarui: omzet Rp{}, laba Rp{}",
            data.total_revenue, data.total_profit
        ),
        data.total_revenue,
    )
    .await?;

    Ok(Json(SaleResponse {
        success: true,
        data,
    }))
}

/// Soft-delete a POS sale and restore deducted ingredient stock.
#[utoipa::path(
    delete,
    path = "/api/v1/pawon/sales/{id}",
    tag = "Sales",
    params(("id" = Uuid, Path, description = "Sale ID")),
    responses(
        (status = 200, description = "Sale deleted & stock restored", body = MessageResponse),
        (status = 404, description = "Not found", body = ErrorResponse)
    )
)]
pub async fn delete_sale(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<MessageResponse>, AppError> {
    let pool = require_db(&state)?;
    let _ = authenticate_user(pool, &headers).await?;
    let current = fetch_sale_by_id(pool, id).await?;

    let old_inputs: Vec<SaleItemInput> = current
        .items
        .iter()
        .map(|i| SaleItemInput {
            product_id: i.product_id,
            qty: i.qty,
        })
        .collect();

    let mut tx = pool.begin().await?;
    let old_needs = compute_ingredient_needs(&mut tx, &old_inputs).await?;
    for (ing_id, qty_restore) in old_needs {
        sqlx::query(
            "UPDATE ingredients SET current_stock = current_stock + $1, updated_at = NOW() WHERE id = $2",
        )
        .bind(qty_restore)
        .bind(ing_id)
        .execute(&mut *tx)
        .await?;
    }

    sqlx::query("UPDATE sales SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    record_activity_log(
        pool,
        "kasir",
        "Hapus",
        "Hapus Transaksi Kasir",
        &format!(
            "Transaksi Rp{} dihapus & stok bahan dikembalikan",
            current.total_revenue
        ),
        current.total_revenue,
    )
    .await?;

    Ok(Json(MessageResponse {
        success: true,
        message: "Transaksi kasir berhasil dihapus".to_string(),
    }))
}

// ==================== DASHBOARD SUMMARY ====================

/// Aggregated dashboard summary (revenue, HPP, profit, low-stock alerts, pending orders, & demo clock).
#[utoipa::path(
    get,
    path = "/api/v1/pawon/dashboard/summary",
    tag = "Dashboard",
    responses(
        (status = 200, description = "Dashboard summary", body = DashboardSummaryResponse)
    )
)]
pub async fn dashboard_summary(
    State(state): State<AppState>,
) -> Result<Json<DashboardSummaryResponse>, AppError> {
    let pool = require_db(&state)?;

    let sales_agg = sqlx::query(
        r#"
        SELECT COALESCE(SUM(total_revenue), 0)::BIGINT AS total_revenue,
               COALESCE(SUM(total_hpp), 0)::BIGINT AS total_hpp,
               COALESCE(SUM(total_profit), 0)::BIGINT AS total_profit,
               COUNT(*)::BIGINT AS sales_count
        FROM sales
        WHERE deleted_at IS NULL
        "#,
    )
    .fetch_one(pool)
    .await?;

    let total_revenue: i64 = sales_agg.get("total_revenue");
    let total_hpp: i64 = sales_agg.get("total_hpp");
    let total_profit: i64 = sales_agg.get("total_profit");
    let sales_count: i64 = sales_agg.get("sales_count");
    let avg_margin_pct = if total_revenue > 0 {
        ((total_profit as f64 / total_revenue as f64) * 10000.0).round() / 100.0
    } else {
        0.0
    };

    let pending_orders_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM orders WHERE deleted_at IS NULL AND status IN ('pending', 'confirmed')",
    )
    .fetch_one(pool)
    .await?;

    let shopping_items_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM shopping_items WHERE deleted_at IS NULL AND is_checked = FALSE",
    )
    .fetch_one(pool)
    .await?;

    let low_stock_rows = sqlx::query(
        r#"
        SELECT i.id, i.name, i.unit, i.current_stock, i.min_threshold,
               i.last_unit_price, i.previous_unit_price, i.supplier_id,
               s.name AS supplier_name, i.created_at, i.updated_at
        FROM ingredients i
        LEFT JOIN suppliers s ON s.id = i.supplier_id AND s.deleted_at IS NULL
        WHERE i.deleted_at IS NULL AND i.current_stock <= i.min_threshold
        ORDER BY i.name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let low_stock_ingredients: Vec<IngredientDto> =
        low_stock_rows.iter().map(map_ingredient_row).collect();
    let low_stock_count = low_stock_ingredients.len();

    let store_id = Uuid::parse_str(STORE_SINGLETON_ID).expect("valid UUID");
    let override_val: Option<String> =
        sqlx::query_scalar("SELECT demo_time_override FROM store_profiles WHERE id = $1")
            .bind(store_id)
            .fetch_optional(pool)
            .await?
            .flatten();

    Ok(Json(DashboardSummaryResponse {
        success: true,
        data: DashboardSummaryDto {
            total_revenue,
            total_hpp,
            total_profit,
            avg_margin_pct,
            sales_count,
            pending_orders_count,
            shopping_items_count,
            low_stock_count,
            low_stock_ingredients,
            demo_clock: build_demo_clock_dto(override_val),
        },
    }))
}
