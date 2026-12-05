use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, state::AppState};
use serde_json::{Value, json};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;

fn test_state(db: Option<sqlx::PgPool>) -> AppState {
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
    AppState::new(db, None, config)
}

async fn json_body(res: axum::response::Response) -> Value {
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap()
}

#[tokio::test]
async fn pos_suggest_and_analytics_report_e2e() {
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

    let app = build_app(test_state(Some(pool.clone())));

    // 1. POST /api/v1/pawon/ai/pos-suggest with Bakpia Keju in cart
    let suggest_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/pos-suggest")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "cartItems": [{ "productName": "Bakpia Keju", "qty": 2 }],
                        "customerNote": "Oleh-oleh keluarga",
                        "limit": 3
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(suggest_res.status(), StatusCode::OK);
    let suggest_json = json_body(suggest_res).await;
    assert_eq!(suggest_json["success"], true);
    let suggestions = suggest_json["suggestions"]
        .as_array()
        .expect("suggestions array");
    assert!(!suggestions.is_empty(), "should return upsell suggestions");
    assert!(suggestions.len() <= 3);
    for s in suggestions {
        let name = s["productName"].as_str().unwrap_or("");
        assert!(
            !name.to_lowercase().contains("bakpia keju"),
            "must exclude item already in cart: {name}"
        );
        assert!(s["pitchScript"].as_str().is_some_and(|p| !p.is_empty()));
        assert!(s["confidence"].as_f64().unwrap_or(0.0) >= 0.65);
    }

    // 2. POST /api/v1/pawon/ai/pos-suggest with empty cart
    let empty_cart_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/pos-suggest")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "cartItems": [], "limit": 2 }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(empty_cart_res.status(), StatusCode::OK);
    let empty_json = json_body(empty_cart_res).await;
    assert_eq!(empty_json["success"], true);
    assert_eq!(empty_json["suggestions"].as_array().unwrap().len(), 2);

    // 3. GET /api/v1/pawon/analytics/report?days=7
    let report_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/api/v1/pawon/analytics/report?days=7")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(report_res.status(), StatusCode::OK);
    let report_json = json_body(report_res).await;
    assert_eq!(report_json["success"], true);
    assert_eq!(report_json["data"]["summary"]["days"], 7);
    assert_eq!(
        report_json["data"]["dailySeries"].as_array().unwrap().len(),
        7
    );
    let matrix = report_json["data"]["menuEngineering"]
        .as_array()
        .expect("menuEngineering array");
    assert!(!matrix.is_empty());
    for item in matrix {
        let q = item["quadrant"].as_str().unwrap_or("");
        assert!(
            matches!(q, "STAR" | "PLOWHORSE" | "PUZZLE" | "DOG"),
            "unexpected quadrant {q}"
        );
    }
    assert!(
        report_json["data"]["aiSummary"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    );
    assert!(
        !report_json["data"]["recommendations"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    // 4. GET /api/v1/pawon/analytics/report?days=30&categoryId=10000000-0000-0000-0000-000000000001
    let filtered_res = app
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/api/v1/pawon/analytics/report?days=30&categoryId=10000000-0000-0000-0000-000000000001")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(filtered_res.status(), StatusCode::OK);
    let filtered_json = json_body(filtered_res).await;
    assert_eq!(filtered_json["data"]["summary"]["days"], 30);
    assert_eq!(
        filtered_json["data"]["dailySeries"]
            .as_array()
            .unwrap()
            .len(),
        30
    );
}

#[tokio::test]
async fn rag_guardrail_history_and_feedback_e2e() {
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

    let app = build_app(test_state(Some(pool)));

    // Login to get Bearer token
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
        .expect("token")
        .to_string();
    let auth_header = format!("Bearer {token}");

    // 1. RAG Knowledge Base retrieval + citations
    let rag_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth_header)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "berapa standar food cost ratio dan menu engineering?" })
                        .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rag_res.status(), StatusCode::OK);
    let rag_json = json_body(rag_res).await;
    assert_eq!(rag_json["intent"], "knowledge_advice");
    assert_eq!(rag_json["requiresConfirmation"], false);
    assert!(!rag_json["citations"].as_array().unwrap().is_empty());

    // 2. Out-of-Scope Guardrail
    let oos_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth_header)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "siapa presiden dan berita politik hari ini?" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(oos_res.status(), StatusCode::OK);
    let oos_json = json_body(oos_res).await;
    assert_eq!(oos_json["intent"], "out_of_scope");
    assert_eq!(oos_json["requiresConfirmation"], false);

    // 3. Clarification Loop for ambiguous command
    let clar_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth_header)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "catat pesanan" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(clar_res.status(), StatusCode::OK);
    let clar_json = json_body(clar_res).await;
    assert_eq!(clar_json["intent"], "clarification_needed");
    assert_eq!(clar_json["requiresConfirmation"], false);

    // 4. Multi-turn history[] correction
    let hist_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth_header)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "message": "bukan keju, maksudku kacang hijau 3 box",
                        "history": [
                            { "role": "user", "content": "payu bakpia keju 3" },
                            { "role": "assistant", "content": "Siap catat penjualan Bakpia Keju 3 box." }
                        ]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(hist_res.status(), StatusCode::OK);
    let hist_json = json_body(hist_res).await;
    assert_eq!(hist_json["intent"], "sale");
    assert_eq!(hist_json["requiresConfirmation"], true);

    // 5. Feedback Loop (POST /api/v1/pawon/ai/feedback)
    let fb_res = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/feedback")
                .header(header::AUTHORIZATION, &auth_header)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "userMessage": "catat pesanan",
                        "aiReply": "Perlu klarifikasi",
                        "rating": "down",
                        "correctionNote": "Harusnya langsung tanya varian bakpia"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(fb_res.status(), StatusCode::OK);
    let fb_json = json_body(fb_res).await;
    assert_eq!(fb_json["success"], true);
    assert_eq!(fb_json["data"]["rating"], "down");
}
