use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, state::AppState};
use serde_json::{Value, json};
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

async fn json_body(res: axum::response::Response) -> Value {
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap()
}

#[tokio::test]
async fn full_daily_userflow_pagi_siang_sore_malam_without_ai() {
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

    let keju_id = "30000000-0000-0000-0000-000000000004";
    let dus_id = "30000000-0000-0000-0000-000000000013";
    let bakpia_keju_id = "40000000-0000-0000-0000-000000000001";

    // 0. Login as Bu Sari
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
    let token = json_body(login_res).await["token"]
        .as_str()
        .unwrap()
        .to_string();

    // Baseline stocks for Keju Cheddar & Dus Bakpia
    let keju_before = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/v1/pawon/ingredients/{keju_id}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await["data"]["currentStock"]
        .as_f64()
        .unwrap();

    let dus_before = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/v1/pawon/ingredients/{dus_id}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await["data"]["currentStock"]
        .as_f64()
        .unwrap();

    // ==================== 1. PAGI (05:30) — Kulakan Pasar & Cek HPP ====================
    let pagi_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "demoTimeOverride": "05:30" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pagi_clock.status(), StatusCode::OK);
    let pagi_json = json_body(pagi_clock).await;
    assert_eq!(pagi_json["data"]["period"], "pagi");
    assert_eq!(pagi_json["data"]["greeting"], "Halo Pagi");

    // Check low-stock ingredients & shopping list
    let low_stock = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/pawon/ingredients?lowStockOnly=true")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await;
    assert!(low_stock["total"].as_i64().unwrap() >= 2);

    // Record morning purchase (+500 gr Keju Cheddar, +50 pcs Dus Bakpia)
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
                        "rawTranscript": "Kulakan pagi keju & dus bakpia",
                        "items": [
                            { "ingredientId": keju_id, "qty": 500.0, "unitPrice": 110 },
                            { "ingredientId": dus_id, "qty": 50.0, "unitPrice": 2000 }
                        ]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pur_res.status(), StatusCode::OK);
    let pur_id = json_body(pur_res).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    // ==================== 2. SIANG (12:30) — Pesanan & Kasir POS ====================
    let siang_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "demoTimeOverride": "12:30" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(json_body(siang_clock).await["data"]["period"], "siang");

    // Incoming customer order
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
                        "customerName": "Pak Joko Wisatawan",
                        "items": [{ "productId": bakpia_keju_id, "qty": 2.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(ord_res.status(), StatusCode::OK);
    let ord_id = json_body(ord_res).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    // Kasir POS sells 2 boxes of Bakpia Pathok Keju (deducts 2*70=140 gr Keju & 2 pcs Dus)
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
                        "note": "Kasir siang Malioboro",
                        "items": [{ "productId": bakpia_keju_id, "qty": 2.0 }]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sale_res.status(), StatusCode::OK);
    let sale_json = json_body(sale_res).await;
    let sale_id = sale_json["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(sale_json["data"]["totalRevenue"], 50000);
    assert_eq!(sale_json["data"]["totalHpp"], 34400);
    assert_eq!(sale_json["data"]["totalProfit"], 15600);

    // ==================== 3. SORE (18:00) — Selesaikan Order & Koreksi Kasir ====================
    let sore_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "demoTimeOverride": "18:00" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(json_body(sore_clock).await["data"]["period"], "sore");

    let complete_ord = app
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
    assert_eq!(complete_ord.status(), StatusCode::OK);

    // Correct sale from 2 boxes -> 1 box (restores 70 gr Keju & 1 pcs Dus)
    let patch_sale = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri(format!("/api/v1/pawon/sales/{sale_id}"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "items": [{ "productId": bakpia_keju_id, "qty": 1.0 }] }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_sale.status(), StatusCode::OK);

    let keju_sore = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/v1/pawon/ingredients/{keju_id}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await["data"]["currentStock"]
        .as_f64()
        .unwrap();
    assert_eq!(keju_sore, keju_before + 500.0 - 70.0);

    let dus_sore = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/v1/pawon/ingredients/{dus_id}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await["data"]["currentStock"]
        .as_f64()
        .unwrap();
    assert_eq!(dus_sore, dus_before + 50.0 - 1.0);

    // ==================== 4. MALAM (20:30) — Tutup Warung, Laporan, & Reset Live WIB ====================
    let malam_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "demoTimeOverride": "20:30" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let malam_json = json_body(malam_clock).await;
    assert_eq!(malam_json["data"]["period"], "malam");
    assert_eq!(malam_json["data"]["greeting"], "Halo Malam");

    let summary = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/pawon/dashboard/summary")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await;
    assert_eq!(summary["data"]["demoClock"]["period"], "malam");
    assert!(summary["data"]["totalRevenue"].as_i64().unwrap() >= 25000);

    let logs = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/pawon/activity-logs?page=1&limit=10")
                    .header(header::AUTHORIZATION, format!("Bearer {token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await;
    assert!(logs["total"].as_i64().unwrap() >= 5);

    // Reset demo clock to Live WIB & clean up test mutations
    let reset_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "demoTimeOverride": null }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(json_body(reset_clock).await["data"]["isSimulated"], false);

    for uri in [
        format!("/api/v1/pawon/sales/{sale_id}"),
        format!("/api/v1/pawon/orders/{ord_id}"),
        format!("/api/v1/pawon/purchases/{pur_id}"),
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
