use axum::{
    Json,
    extract::{Query, State},
};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::{
    error::AppError,
    models::analytics::{
        AnalyticsReportDto, AnalyticsReportQuery, AnalyticsReportResponse, AnalyticsSummaryDto,
        CategoryAnalyticsDto, DailyAnalyticsPoint, MenuEngineeringItemDto,
        MenuEngineeringSummaryDto,
    },
    state::AppState,
};

fn require_db(state: &AppState) -> Result<&PgPool, AppError> {
    state
        .db
        .as_ref()
        .ok_or_else(|| AppError::Internal("Database is not configured".to_string()))
}

fn round2(val: f64) -> f64 {
    (val * 100.0).round() / 100.0
}

/// Comprehensive business analytics, daily time-series, category breakdown, and Menu Engineering Matrix.
#[utoipa::path(
    get,
    path = "/api/v1/pawon/analytics/report",
    tag = "Analytics",
    params(AnalyticsReportQuery),
    responses(
        (status = 200, description = "Analytics report with Menu Engineering Matrix", body = AnalyticsReportResponse)
    )
)]
pub async fn analytics_report(
    State(state): State<AppState>,
    Query(query): Query<AnalyticsReportQuery>,
) -> Result<Json<AnalyticsReportResponse>, AppError> {
    let pool = require_db(&state)?;
    let days = query.days.unwrap_or(7).clamp(1, 90);

    let target_margin_pct: f64 =
        sqlx::query_scalar("SELECT target_margin_pct FROM store_profiles LIMIT 1")
            .fetch_optional(pool)
            .await?
            .unwrap_or(35.0);

    // 1. Period Summary
    let sales_agg = sqlx::query(
        r#"
        SELECT COALESCE(SUM(s.total_revenue), 0)::BIGINT AS total_revenue,
               COALESCE(SUM(s.total_hpp), 0)::BIGINT AS total_hpp,
               COALESCE(SUM(s.total_profit), 0)::BIGINT AS total_profit,
               COUNT(*)::BIGINT AS sales_count
        FROM sales s
        WHERE s.deleted_at IS NULL
          AND s.created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
        "#,
    )
    .bind(days)
    .fetch_one(pool)
    .await?;

    let total_revenue: i64 = sales_agg.get("total_revenue");
    let total_hpp: i64 = sales_agg.get("total_hpp");
    let total_profit: i64 = sales_agg.get("total_profit");
    let sales_count: i64 = sales_agg.get("sales_count");

    let total_units_sold: f64 = sqlx::query_scalar(
        r#"
        SELECT COALESCE(SUM(si.qty), 0)::DOUBLE PRECISION
        FROM sale_items si
        INNER JOIN sales s ON s.id = si.sale_id
        WHERE s.deleted_at IS NULL
          AND s.created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
        "#,
    )
    .bind(days)
    .fetch_one(pool)
    .await?;

    let total_purchases: i64 = sqlx::query_scalar(
        r#"
        SELECT COALESCE(SUM(total_spent), 0)::BIGINT
        FROM purchases
        WHERE deleted_at IS NULL
          AND created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
        "#,
    )
    .bind(days)
    .fetch_one(pool)
    .await?;

    let orders_count: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)::BIGINT
        FROM orders
        WHERE deleted_at IS NULL
          AND created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
        "#,
    )
    .bind(days)
    .fetch_one(pool)
    .await?;

    let avg_margin_pct = if total_revenue > 0 {
        round2((total_profit as f64 / total_revenue as f64) * 100.0)
    } else {
        0.0
    };

    let food_cost_ratio_pct = if total_revenue > 0 {
        round2((total_hpp as f64 / total_revenue as f64) * 100.0)
    } else {
        0.0
    };

    let food_cost_status = if total_revenue == 0 {
        "no_data".to_string()
    } else if food_cost_ratio_pct <= 35.0 {
        "healthy".to_string()
    } else if food_cost_ratio_pct <= 45.0 {
        "warning".to_string()
    } else {
        "critical".to_string()
    };

    // 2. Daily Time-Series (WIB date buckets across the requested lookback window)
    let daily_rows = sqlx::query(
        r#"
        WITH date_series AS (
            SELECT generate_series(
                (NOW() AT TIME ZONE 'Asia/Jakarta')::date - ($1::INT - 1),
                (NOW() AT TIME ZONE 'Asia/Jakarta')::date,
                INTERVAL '1 day'
            )::date AS d
        ),
        daily_sales AS (
            SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d,
                   COALESCE(SUM(total_revenue), 0)::BIGINT AS revenue,
                   COALESCE(SUM(total_hpp), 0)::BIGINT AS hpp,
                   COALESCE(SUM(total_profit), 0)::BIGINT AS profit,
                   COUNT(*)::BIGINT AS sales_count
            FROM sales
            WHERE deleted_at IS NULL
              AND created_at >= NOW() - ($2::BIGINT * INTERVAL '1 day')
            GROUP BY 1
        ),
        daily_purchases AS (
            SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS d,
                   COALESCE(SUM(total_spent), 0)::BIGINT AS purchases_spent
            FROM purchases
            WHERE deleted_at IS NULL
              AND created_at >= NOW() - ($2::BIGINT * INTERVAL '1 day')
            GROUP BY 1
        )
        SELECT TO_CHAR(ds.d, 'YYYY-MM-DD') AS date_str,
               COALESCE(sa.revenue, 0)::BIGINT AS revenue,
               COALESCE(sa.hpp, 0)::BIGINT AS hpp,
               COALESCE(sa.profit, 0)::BIGINT AS profit,
               COALESCE(sa.sales_count, 0)::BIGINT AS sales_count,
               COALESCE(pu.purchases_spent, 0)::BIGINT AS purchases_spent
        FROM date_series ds
        LEFT JOIN daily_sales sa ON sa.d = ds.d
        LEFT JOIN daily_purchases pu ON pu.d = ds.d
        ORDER BY ds.d ASC
        "#,
    )
    .bind(days as i32)
    .bind(days)
    .fetch_all(pool)
    .await?;

    let daily_series: Vec<DailyAnalyticsPoint> = daily_rows
        .into_iter()
        .map(|r| DailyAnalyticsPoint {
            date: r.get("date_str"),
            revenue: r.get("revenue"),
            hpp: r.get("hpp"),
            profit: r.get("profit"),
            sales_count: r.get("sales_count"),
            purchases_spent: r.get("purchases_spent"),
        })
        .collect();

    // 3. Category Breakdown
    let cat_rows = sqlx::query(
        r#"
        SELECT c.id AS category_id,
               COALESCE(c.name, 'Lainnya') AS category_name,
               COALESCE(SUM(si.qty), 0)::DOUBLE PRECISION AS units_sold,
               COALESCE(SUM(si.subtotal_revenue), 0)::BIGINT AS revenue,
               COALESCE(SUM(si.subtotal_hpp), 0)::BIGINT AS hpp,
               COALESCE(SUM(si.subtotal_profit), 0)::BIGINT AS profit
        FROM sale_items si
        INNER JOIN sales s ON s.id = si.sale_id AND s.deleted_at IS NULL
        INNER JOIN products p ON p.id = si.product_id AND p.deleted_at IS NULL
        LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
        WHERE s.created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
        GROUP BY c.id, c.name
        ORDER BY revenue DESC, category_name ASC
        "#,
    )
    .bind(days)
    .fetch_all(pool)
    .await?;

    let category_breakdown: Vec<CategoryAnalyticsDto> = cat_rows
        .into_iter()
        .map(|r| {
            let category_id: Option<Uuid> = r.get("category_id");
            let category_name: String = r.get("category_name");
            let units_sold: f64 = r.get("units_sold");
            let revenue: i64 = r.get("revenue");
            let hpp: i64 = r.get("hpp");
            let profit: i64 = r.get("profit");
            let margin_pct = if revenue > 0 {
                round2((profit as f64 / revenue as f64) * 100.0)
            } else {
                0.0
            };
            let revenue_share_pct = if total_revenue > 0 {
                round2((revenue as f64 / total_revenue as f64) * 100.0)
            } else {
                0.0
            };
            CategoryAnalyticsDto {
                category_id,
                category_name,
                units_sold: round2(units_sold),
                revenue,
                hpp,
                profit,
                margin_pct,
                revenue_share_pct,
            }
        })
        .collect();

    // 4. Menu Engineering Matrix (Kasavana & Smith)
    let product_rows = sqlx::query(
        r#"
        WITH product_hpp AS (
            SELECT p.id,
                   p.name,
                   p.selling_price,
                   p.category_id,
                   c.name AS category_name,
                   COALESCE(ROUND(SUM(r.qty_per_unit * i.last_unit_price)), 0)::BIGINT AS hpp
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id AND c.deleted_at IS NULL
            LEFT JOIN product_recipes r ON r.product_id = p.id
            LEFT JOIN ingredients i ON i.id = r.ingredient_id AND i.deleted_at IS NULL
            WHERE p.deleted_at IS NULL
              AND ($2::UUID IS NULL OR p.category_id = $2)
            GROUP BY p.id, p.name, p.selling_price, p.category_id, c.name
        ),
        product_sales AS (
            SELECT si.product_id,
                   COALESCE(SUM(si.qty), 0)::DOUBLE PRECISION AS units_sold,
                   COALESCE(SUM(si.subtotal_revenue), 0)::BIGINT AS total_revenue,
                   COALESCE(SUM(si.subtotal_profit), 0)::BIGINT AS total_profit
            FROM sale_items si
            INNER JOIN sales s ON s.id = si.sale_id AND s.deleted_at IS NULL
            WHERE s.created_at >= NOW() - ($1::BIGINT * INTERVAL '1 day')
            GROUP BY si.product_id
        )
        SELECT ph.id AS product_id,
               ph.name AS product_name,
               ph.category_name,
               ph.selling_price,
               ph.hpp,
               COALESCE(ps.units_sold, 0)::DOUBLE PRECISION AS units_sold,
               COALESCE(ps.total_revenue, 0)::BIGINT AS total_revenue,
               COALESCE(ps.total_profit, 0)::BIGINT AS total_profit
        FROM product_hpp ph
        LEFT JOIN product_sales ps ON ps.product_id = ph.id
        ORDER BY units_sold DESC, ph.name ASC
        "#,
    )
    .bind(days)
    .bind(query.category_id)
    .fetch_all(pool)
    .await?;

    struct RawMenuRow {
        product_id: Uuid,
        product_name: String,
        category_name: Option<String>,
        selling_price: i64,
        hpp: i64,
        contribution_margin: i64,
        margin_pct: f64,
        food_cost_pct: f64,
        units_sold: f64,
        total_revenue: i64,
        total_profit: i64,
    }

    let raw_items: Vec<RawMenuRow> = product_rows
        .into_iter()
        .map(|r| {
            let selling_price: i64 = r.get("selling_price");
            let hpp: i64 = r.get("hpp");
            let contribution_margin = selling_price - hpp;
            let margin_pct = if selling_price > 0 {
                round2((contribution_margin as f64 / selling_price as f64) * 100.0)
            } else {
                0.0
            };
            let food_cost_pct = if selling_price > 0 {
                round2((hpp as f64 / selling_price as f64) * 100.0)
            } else {
                0.0
            };
            RawMenuRow {
                product_id: r.get("product_id"),
                product_name: r.get("product_name"),
                category_name: r.get("category_name"),
                selling_price,
                hpp,
                contribution_margin,
                margin_pct,
                food_cost_pct,
                units_sold: round2(r.get("units_sold")),
                total_revenue: r.get("total_revenue"),
                total_profit: r.get("total_profit"),
            }
        })
        .collect();

    let count = raw_items.len() as f64;
    let avg_units_sold = if count > 0.0 {
        round2(raw_items.iter().map(|i| i.units_sold).sum::<f64>() / count)
    } else {
        0.0
    };
    let avg_contribution_margin = if count > 0.0 {
        round2(
            raw_items
                .iter()
                .map(|i| i.contribution_margin as f64)
                .sum::<f64>()
                / count,
        )
    } else {
        0.0
    };

    let mut star_count = 0;
    let mut plowhorse_count = 0;
    let mut puzzle_count = 0;
    let mut dog_count = 0;
    let mut top_star_name: Option<String> = None;
    let mut top_plowhorse_name: Option<String> = None;
    let mut top_puzzle_name: Option<String> = None;

    let menu_engineering: Vec<MenuEngineeringItemDto> = raw_items
        .into_iter()
        .map(|item| {
            let high_pop = item.units_sold >= avg_units_sold && item.units_sold > 0.0;
            let high_cm = (item.contribution_margin as f64) >= avg_contribution_margin;

            let (quadrant, action_advice) = match (high_pop, high_cm) {
                (true, true) => {
                    star_count += 1;
                    if top_star_name.is_none() {
                        top_star_name = Some(item.product_name.clone());
                    }
                    (
                        "STAR".to_string(),
                        "Pertahankan resep & kualitas; tampilkan di etalase utama kasir."
                            .to_string(),
                    )
                }
                (true, false) => {
                    plowhorse_count += 1;
                    if top_plowhorse_name.is_none() {
                        top_plowhorse_name = Some(item.product_name.clone());
                    }
                    (
                        "PLOWHORSE".to_string(),
                        "Laris tapi margin tipis: evaluasi supplier bahan atau naikkan harga tipis Rp1.000-Rp2.000."
                            .to_string(),
                    )
                }
                (false, true) => {
                    puzzle_count += 1;
                    if top_puzzle_name.is_none() {
                        top_puzzle_name = Some(item.product_name.clone());
                    }
                    (
                        "PUZZLE".to_string(),
                        "Margin tinggi tapi belum banyak dikenal: jadikan paket bundling dengan menu Star di POS."
                            .to_string(),
                    )
                }
                (false, false) => {
                    dog_count += 1;
                    (
                        "DOG".to_string(),
                        "Penjualan & margin rendah: perbarui resep/kemasan atau pertimbangkan kurangi stok."
                            .to_string(),
                    )
                }
            };

            MenuEngineeringItemDto {
                product_id: item.product_id,
                product_name: item.product_name,
                category_name: item.category_name,
                selling_price: item.selling_price,
                hpp: item.hpp,
                contribution_margin: item.contribution_margin,
                margin_pct: item.margin_pct,
                food_cost_pct: item.food_cost_pct,
                units_sold: item.units_sold,
                total_revenue: item.total_revenue,
                total_profit: item.total_profit,
                quadrant,
                action_advice,
            }
        })
        .collect();

    // 5. AI Executive Summary & Actionable Recommendations
    let mut recommendations = Vec::new();
    if total_revenue > 0 {
        if food_cost_ratio_pct <= 35.0 {
            recommendations.push(format!(
                "Food Cost Ratio berada di {food_cost_ratio_pct:.1}% (standar ideal F&B 28%-35%), margin bersih sangat sehat."
            ));
        } else if food_cost_ratio_pct <= 45.0 {
            recommendations.push(format!(
                "Food Cost Ratio {food_cost_ratio_pct:.1}% masih dalam batas UMKM (<45%), tetapi perlu kontrol porsi agar mendekati target 35%."
            ));
        } else {
            recommendations.push(format!(
                "PERINGATAN: Food Cost Ratio {food_cost_ratio_pct:.1}% melampaui batas aman UMKM 45%. Segera audit HPP bahan termahal."
            ));
        }
    } else {
        recommendations.push(
            "Belum ada transaksi penjualan pada rentang hari ini. Mulai catat penjualan di Kasir POS untuk analisis Menu Engineering."
                .to_string(),
        );
    }

    if let Some(star) = &top_star_name {
        recommendations.push(format!(
            "Menu STAR unggulan: {star}. Jadikan produk jangkar paket oleh-oleh."
        ));
    }
    if let Some(plow) = &top_plowhorse_name {
        recommendations.push(format!(
            "Menu PLOWHORSE perlu optimasi: {plow}. Pertimbangkan penyesuaian harga jual atau cari supplier bahan lebih hemat."
        ));
    }
    if let Some(puzzle) = &top_puzzle_name {
        recommendations.push(format!(
            "Menu PUZZLE berpotensi cuan: {puzzle}. Aktifkan upsell di Kasir POS untuk mendongkrak volume."
        ));
    }

    let ai_summary = if total_revenue > 0 {
        format!(
            "Selama {days} hari terakhir, omzet mencapai Rp{total_revenue} dengan profit Rp{total_profit} (margin rata-rata {avg_margin_pct:.1}%, Food Cost Ratio {food_cost_ratio_pct:.1}%). Menu Engineering mencatat {star_count} Star, {plowhorse_count} Plowhorse, {puzzle_count} Puzzle, dan {dog_count} Dog."
        )
    } else {
        format!(
            "Ringkasan {days} hari terakhir siap digunakan. Total {star_count} Star, {plowhorse_count} Plowhorse, {puzzle_count} Puzzle, dan {dog_count} Dog terdata dari katalog resep."
        )
    };

    Ok(Json(AnalyticsReportResponse {
        success: true,
        data: AnalyticsReportDto {
            summary: AnalyticsSummaryDto {
                days,
                total_revenue,
                total_hpp,
                total_profit,
                avg_margin_pct,
                food_cost_ratio_pct,
                food_cost_status,
                target_margin_pct,
                sales_count,
                total_units_sold: round2(total_units_sold),
                total_purchases,
                orders_count,
            },
            daily_series,
            category_breakdown,
            menu_engineering_summary: MenuEngineeringSummaryDto {
                avg_units_sold,
                avg_contribution_margin,
                star_count,
                plowhorse_count,
                puzzle_count,
                dog_count,
            },
            menu_engineering,
            ai_summary,
            recommendations,
        },
    }))
}
