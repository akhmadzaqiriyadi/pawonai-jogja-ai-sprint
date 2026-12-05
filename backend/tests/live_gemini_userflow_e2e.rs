use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, state::AppState};
use serde_json::{Value, json};
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;

fn live_test_state(db: Option<sqlx::PgPool>, gemini_api_key: String) -> AppState {
    let config = AppConfig {
        host: "127.0.0.1".to_string(),
        port: 8080,
        env: "development".to_string(),
        database_url: None,
        db_max_connections: 5,
        redis_url: None,
        cors_allowed_origins: Vec::new(),
        gemini_api_key: Some(gemini_api_key),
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
async fn live_gemini_full_demo_userflow_pagi_siang_sore_malam() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter("warn")
        .with_test_writer()
        .try_init();
    let Ok(db_url) = std::env::var("DATABASE_URL") else {
        return;
    };
    let Ok(gemini_key) = std::env::var("GEMINI_API_KEY") else {
        return;
    };
    if gemini_key.trim().is_empty() {
        return;
    }

    let pool = PgPoolOptions::new()
        .max_connections(3)
        .connect(&db_url)
        .await
        .expect("connect to test postgres");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");

    let app = build_app(live_test_state(Some(pool), gemini_key));

    // 1. Login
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
    let auth = format!("Bearer {token}");

    // 2. PAGI (05:30): Demo Clock + Voice Command Kulakan Jawa + HITL Agree
    let pagi_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "mode": "pagi" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pagi_clock.status(), StatusCode::OK);

    let voice_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/voice-command")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "transcript": "tuku keju 500 gr 55 ewu",
                        "autoExecute": false
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(voice_res.status(), StatusCode::OK);
    let voice_json = json_body(voice_res).await;
    assert_eq!(voice_json["parserMode"], "gemini");
    assert_eq!(voice_json["intent"], "purchase");
    assert_eq!(voice_json["requiresConfirmation"], true);
    let proposal_id = voice_json["proposal"]["id"]
        .as_str()
        .expect("proposal id")
        .to_string();

    let accept_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(format!("/api/v1/pawon/ai/proposals/{proposal_id}/accept"))
                .header(header::AUTHORIZATION, &auth)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(accept_res.status(), StatusCode::OK);
    let accept_json = json_body(accept_res).await;
    assert_eq!(accept_json["data"]["status"], "accepted");

    // 3. SIANG (12:30): POS Upsell Suggest + Multi-Turn Copilot Sale Correction + HITL Agree
    let siang_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "mode": "siang" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(siang_clock.status(), StatusCode::OK);

    let pos_suggest_res = app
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
    assert_eq!(pos_suggest_res.status(), StatusCode::OK);
    let pos_suggest_json = json_body(pos_suggest_res).await;
    assert!(
        !pos_suggest_json["suggestions"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    let copilot_corr_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "message": "bukan keju, maksudku payu bakpia kacang hijau 3 box",
                        "history": [
                            { "role": "user", "content": "payu bakpia keju 3 box" },
                            { "role": "assistant", "content": "Siap catat penjualan Bakpia Keju 3 box." }
                        ]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(copilot_corr_res.status(), StatusCode::OK);
    let copilot_corr_json = json_body(copilot_corr_res).await;
    assert_eq!(copilot_corr_json["parserMode"], "gemini");
    assert_eq!(copilot_corr_json["intent"], "sale");
    if let Some(sale_prop_id) = copilot_corr_json["proposal"]["id"].as_str() {
        let accept_sale = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri(format!("/api/v1/pawon/ai/proposals/{sale_prop_id}/accept"))
                    .header(header::AUTHORIZATION, &auth)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(accept_sale.status(), StatusCode::OK);
    }

    // 4. SORE (18:00): RAG Knowledge Advice + Out-of-Scope Guardrail + Feedback Loop
    let rag_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "berapa standar food cost ratio UMKM dan strategi menu engineering?" })
                        .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rag_res.status(), StatusCode::OK);
    let rag_json = json_body(rag_res).await;
    assert_eq!(rag_json["parserMode"], "gemini");
    assert!(!rag_json["citations"].as_array().unwrap().is_empty());

    let oos_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "siapa presiden dan berita politik hari ini?" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(oos_res.status(), StatusCode::OK);
    assert_eq!(json_body(oos_res).await["intent"], "out_of_scope");

    let fb_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/feedback")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "userMessage": "berapa standar food cost ratio UMKM?",
                        "aiReply": rag_json["assistantReply"],
                        "rating": "up",
                        "correctionNote": "Penjelasan sangat jelas"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(fb_res.status(), StatusCode::OK);

    // 5. MALAM (20:30): Analytics Report (Menu Engineering) + AI Insights + Reset Demo Clock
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
    assert!(
        report_json["data"]["summary"]["totalRevenue"]
            .as_i64()
            .unwrap_or(0)
            > 0
    );
    assert!(
        !report_json["data"]["menuEngineering"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    let insights_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::GET)
                .uri("/api/v1/pawon/ai/insights")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(insights_res.status(), StatusCode::OK);

    let reset_clock = app
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, &auth)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "mode": "live" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(reset_clock.status(), StatusCode::OK);
}
