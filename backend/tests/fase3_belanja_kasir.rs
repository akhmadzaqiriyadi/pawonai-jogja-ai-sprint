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
async fn shopping_purchases_orders_sales_reconciliation_and_summary_e2e() {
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

    // Login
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

    // Setup dedicated Ingredient & Product for isolated stock reconciliation assertions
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
                        "name": format!("Gula Aren {suffix}"),
                        "unit": "gr",
                        "currentStock": 500.0,
                        "minThreshold": 100.0,
                        "lastUnitPrice": 30
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ing_res.status(), StatusCode::OK);
    let ing_id =
        serde_json::from_slice::<Value>(&ing_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap()["data"]["id"]
            .as_str()
            .unwrap()
            .to_string();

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
                        "name": format!("Es Kopi Aren {suffix}"),
                        "sellingPrice": 15000,
                        "unit": "cup",
                        "recipes": [{ "ingredientId": ing_id, "qtyPerUnit": 50.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(prod_res.status(), StatusCode::OK);
    let prod_id =
        serde_json::from_slice::<Value>(&prod_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap()["data"]["id"]
            .as_str()
            .unwrap()
            .to_string();

    // 1. Shopping Item CRUD
    let shop_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/shopping-items")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "name": format!("Gula Aren {suffix}"),
                        "qtyAmount": 250.0,
                        "unit": "gr",
                        "estimatedCost": 7500
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(shop_res.status(), StatusCode::OK);
    let shop_id =
        serde_json::from_slice::<Value>(&shop_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap()["data"]["id"]
            .as_str()
            .unwrap()
            .to_string();

    let patch_shop = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/shopping-items/{shop_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "isChecked": true }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_shop.status(), StatusCode::OK);

    // 2. Purchase Create (+200 gr -> 700 gr) & Update (+300 gr -> 800 gr)
    let pur_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/purchases")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "sourceType": "manual",
                        "rawTranscript": "Beli gula aren",
                        "items": [{ "ingredientId": ing_id, "qty": 200.0, "unitPrice": 32 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pur_res.status(), StatusCode::OK);
    let pur_id =
        serde_json::from_slice::<Value>(&pur_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap()["data"]["id"]
            .as_str()
            .unwrap()
            .to_string();

    let patch_pur = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/purchases/{pur_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "items": [{ "ingredientId": ing_id, "qty": 300.0, "unitPrice": 35 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_pur.status(), StatusCode::OK);

    // Stock should now be 500 + 300 = 800
    let ing_after_pur = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/v1/pawon/ingredients/{ing_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let stock_after_pur = serde_json::from_slice::<Value>(
        &ing_after_pur
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap()["data"]["currentStock"]
        .as_f64()
        .unwrap();
    assert_eq!(stock_after_pur, 800.0);

    // 3. Order Create & Update
    let ord_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/orders")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "customerName": "Mas Budi",
                        "items": [{ "productId": prod_id, "qty": 2.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ord_res.status(), StatusCode::OK);
    let ord_id =
        serde_json::from_slice::<Value>(&ord_res.into_body().collect().await.unwrap().to_bytes())
            .unwrap()["data"]["id"]
            .as_str()
            .unwrap()
            .to_string();

    let patch_ord = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/orders/{ord_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "status": "completed" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_ord.status(), StatusCode::OK);

    // 4. Sale POS Create (4 cups * 50 gr = 200 gr deducted -> 600 gr) & Update (2 cups -> 700 gr) & Delete (restores -> 800 gr)
    let sale_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/sales")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "note": "Kasir siang",
                        "items": [{ "productId": prod_id, "qty": 4.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sale_res.status(), StatusCode::OK);
    let sale_json: Value =
        serde_json::from_slice(&sale_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let sale_id = sale_json["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(sale_json["data"]["totalRevenue"], 60000);
    // unit_hpp = 50 * 35 = 1750, 4 cups = 7000
    assert_eq!(sale_json["data"]["totalHpp"], 7000);
    assert_eq!(sale_json["data"]["totalProfit"], 53000);

    let patch_sale = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/sales/{sale_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "items": [{ "productId": prod_id, "qty": 2.0 }] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_sale.status(), StatusCode::OK);

    let ing_after_patch_sale = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/v1/pawon/ingredients/{ing_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let stock_mid = serde_json::from_slice::<Value>(
        &ing_after_patch_sale
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap()["data"]["currentStock"]
        .as_f64()
        .unwrap();
    assert_eq!(stock_mid, 700.0);

    // Delete sale -> restores to 800.0
    let del_sale = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::DELETE)
                .uri(format!("/api/v1/pawon/sales/{sale_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(del_sale.status(), StatusCode::OK);

    let ing_after_del_sale = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/v1/pawon/ingredients/{ing_id}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let stock_restored = serde_json::from_slice::<Value>(
        &ing_after_del_sale
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap()["data"]["currentStock"]
        .as_f64()
        .unwrap();
    assert_eq!(stock_restored, 800.0);

    // 5. Dashboard Summary
    let sum_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/dashboard/summary")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sum_res.status(), StatusCode::OK);
    let sum_json: Value =
        serde_json::from_slice(&sum_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(sum_json["data"]["totalRevenue"].as_i64().unwrap() >= 100000);
    assert!(sum_json["data"]["lowStockCount"].as_u64().unwrap() >= 2);

    // Cleanup test records
    for uri in [
        format!("/api/v1/pawon/shopping-items/{shop_id}"),
        format!("/api/v1/pawon/purchases/{pur_id}"),
        format!("/api/v1/pawon/orders/{ord_id}"),
        format!("/api/v1/pawon/products/{prod_id}"),
        format!("/api/v1/pawon/ingredients/{ing_id}"),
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
}
