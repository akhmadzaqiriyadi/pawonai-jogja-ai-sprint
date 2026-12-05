use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, state::AppState};
use serde_json::Value;
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;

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
async fn get_endpoints_support_pagination_and_filters() {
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

    // 1. Categories pagination (limit=2 -> 2 items, total >= 4, totalPages >= 2)
    let cat_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/categories?page=1&limit=2")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(cat_res.status(), StatusCode::OK);
    let cat_json: Value =
        serde_json::from_slice(&cat_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(cat_json["items"].as_array().unwrap().len(), 2);
    assert_eq!(cat_json["page"], 1);
    assert_eq!(cat_json["limit"], 2);
    assert!(cat_json["total"].as_i64().unwrap() >= 4);
    assert!(cat_json["totalPages"].as_i64().unwrap() >= 2);

    // 2. Suppliers search + pagination
    let sup_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/suppliers?search=Beringharjo&page=1&limit=5")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sup_res.status(), StatusCode::OK);
    let sup_json: Value =
        serde_json::from_slice(&sup_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(sup_json["total"].as_i64().unwrap() >= 1);

    // 3. Ingredients pagination + lowStockOnly + wildcard-safe search
    let ing_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/ingredients?lowStockOnly=true&page=1&limit=1")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ing_res.status(), StatusCode::OK);
    let ing_json: Value =
        serde_json::from_slice(&ing_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(ing_json["items"].as_array().unwrap().len(), 1);
    assert!(ing_json["total"].as_i64().unwrap() >= 2);

    // 4. Products filter by categoryId + pagination
    let prod_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/products?categoryId=10000000-0000-0000-0000-000000000001&page=1&limit=5")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(prod_res.status(), StatusCode::OK);
    let prod_json: Value =
        serde_json::from_slice(&prod_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(prod_json["total"].as_i64().unwrap() >= 2);

    // 5. Shopping items filter by isChecked=false
    let shop_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/shopping-items?isChecked=false&page=1&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(shop_res.status(), StatusCode::OK);
    let shop_json: Value =
        serde_json::from_slice(&shop_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(shop_json["total"].as_i64().unwrap() >= 2);

    // 6. Orders filter by status=pending
    let ord_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/orders?status=pending&page=1&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ord_res.status(), StatusCode::OK);
    let ord_json: Value =
        serde_json::from_slice(&ord_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(ord_json["total"].as_i64().unwrap() >= 1);

    // 7. Purchases pagination + sourceType filter
    let pur_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/purchases?sourceType=manual&page=1&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pur_res.status(), StatusCode::OK);
    let pur_json: Value =
        serde_json::from_slice(&pur_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(pur_json["page"], 1);
    assert_eq!(pur_json["limit"], 10);

    // 8. Sales pagination + invalid date returns 400
    let bad_sales = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/sales?startDate=not-a-date")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(bad_sales.status(), StatusCode::BAD_REQUEST);

    let sales_res = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/sales?page=1&limit=5")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sales_res.status(), StatusCode::OK);
    let sales_json: Value =
        serde_json::from_slice(&sales_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(sales_json["total"].as_i64().unwrap() >= 1);
}
