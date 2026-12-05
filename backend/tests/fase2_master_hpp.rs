use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, state::AppState};
use serde_json::{Value, json};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;
use uuid::Uuid;

fn test_state(db: sqlx::PgPool) -> AppState {
    let config = AppConfig {
        host: "127.0.0.1".to_string(),
        port: 8080,
        env: "development".to_string(),
        database_url: None,
        db_max_connections: 5,
        redis_url: None,
        cors_allowed_origins: Vec::new(),
        gemini_api_key: None,
        gemini_model: "gemini-2.5-flash".to_string(),
        admin_pin: None,
    };
    AppState::new(Some(db), None, config)
}

#[tokio::test]
async fn master_categories_suppliers_ingredients_and_products_hpp_e2e() {
    let Ok(db_url) = std::env::var("DATABASE_URL") else {
        return;
    };
    let pool = PgPoolOptions::new()
        .max_connections(3)
        .connect(&db_url)
        .await
        .expect("connect to test postgres");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");

    let app = build_app(test_state(pool));

    // Login first
    let login_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/auth/login")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "phone": "081227009988", "pin": "123456" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(login_res.status(), StatusCode::OK);
    let login_json: Value =
        serde_json::from_slice(&login_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let token = login_json["token"].as_str().unwrap().to_string();

    let suffix = &Uuid::new_v4().simple().to_string()[..6];

    // 1. Verify seeded low-stock ingredients filter
    let low_stock_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/ingredients?lowStockOnly=true")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(low_stock_res.status(), StatusCode::OK);
    let low_stock_json: Value = serde_json::from_slice(
        &low_stock_res
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    assert!(low_stock_json["items"].as_array().unwrap().len() >= 2);

    // 1b. Verify real Bakpia Pathok Jogja BOM HPP calculations
    let keju_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/products/40000000-0000-0000-0000-000000000001")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(keju_res.status(), StatusCode::OK);
    let keju_json: Value =
        serde_json::from_slice(&keju_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(keju_json["data"]["hpp"], 17200);
    assert_eq!(keju_json["data"]["sellingPrice"], 25000);

    let kacang_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/products/40000000-0000-0000-0000-000000000002")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(kacang_res.status(), StatusCode::OK);
    let kacang_json: Value =
        serde_json::from_slice(&kacang_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap();
    assert_eq!(kacang_json["data"]["hpp"], 12890);

    // 2. Category CRUD
    let cat_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/categories")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "name": format!("Jajanan {suffix}") }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(cat_res.status(), StatusCode::OK);
    let cat_json: Value =
        serde_json::from_slice(&cat_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let cat_id = cat_json["data"]["id"].as_str().unwrap().to_string();

    // 3. Supplier CRUD
    let sup_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/suppliers")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "name": format!("Supplier Test {suffix}"),
                        "phone": "081299988877",
                        "marketLocation": "Pasar Prawirotaman"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sup_res.status(), StatusCode::OK);
    let sup_json: Value =
        serde_json::from_slice(&sup_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let sup_id = sup_json["data"]["id"].as_str().unwrap().to_string();

    // 4. Ingredient CRUD + Price Delta + Low Stock
    let ing_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ingredients")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "name": format!("Cokelat Bubuk {suffix}"),
                        "unit": "gr",
                        "currentStock": 100.0,
                        "minThreshold": 200.0,
                        "lastUnitPrice": 100,
                        "supplierId": sup_id
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ing_res.status(), StatusCode::OK);
    let ing_json: Value =
        serde_json::from_slice(&ing_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let ing_id = ing_json["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(ing_json["data"]["isLowStock"], true);

    // Update price 100 -> 120 (+20%)
    let patch_ing_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/ingredients/{ing_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "lastUnitPrice": 120 }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_ing_res.status(), StatusCode::OK);
    let patch_ing_json: Value = serde_json::from_slice(
        &patch_ing_res
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    assert_eq!(patch_ing_json["data"]["priceDeltaPct"], 20.0);

    // 5. Product + BOM Recipe -> HPP = 50 * 120 = 6000, Selling = 10000, Margin = 4000 (40%)
    let prod_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/products")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "name": format!("Kue Cokelat {suffix}"),
                        "categoryId": cat_id,
                        "sellingPrice": 10000,
                        "unit": "box",
                        "recipes": [{ "ingredientId": ing_id, "qtyPerUnit": 50.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(prod_res.status(), StatusCode::OK);
    let prod_json: Value =
        serde_json::from_slice(&prod_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let prod_id = prod_json["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(prod_json["data"]["hpp"], 6000);
    assert_eq!(prod_json["data"]["marginAmount"], 4000);
    assert_eq!(prod_json["data"]["marginPct"], 40.0);

    // 6. Soft-delete cleanup (product -> ingredient -> supplier -> category)
    for uri in [
        format!("/api/v1/pawon/products/{prod_id}"),
        format!("/api/v1/pawon/ingredients/{ing_id}"),
        format!("/api/v1/pawon/suppliers/{sup_id}"),
        format!("/api/v1/pawon/categories/{cat_id}"),
    ] {
        let del = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::DELETE)
                    .uri(&uri)
                    .header(header::AUTHORIZATION, format!("Bearer {token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(del.status(), StatusCode::OK);
    }

    let get_deleted_prod = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/v1/pawon/products/{prod_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_deleted_prod.status(), StatusCode::NOT_FOUND);
}
