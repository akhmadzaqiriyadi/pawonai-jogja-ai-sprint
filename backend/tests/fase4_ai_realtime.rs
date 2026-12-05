use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{
    build_app, config::AppConfig, routes::ws::compute_rfc6455_accept_key, state::AppState,
};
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

#[test]
fn computes_rfc6455_accept_key_accurately() {
    assert_eq!(
        compute_rfc6455_accept_key("dGhlIHNhbXBsZSBub25jZQ=="),
        "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="
    );
}

#[tokio::test]
async fn ai_hitl_accept_reject_insights_notifications_and_reminders_e2e() {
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
    let keju_id = "30000000-0000-0000-0000-000000000004";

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
    let token = json_body(login_res).await["token"]
        .as_str()
        .unwrap()
        .to_string();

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

    // 1. Voice command Javanese ("tuku keju 200 gr 22 ewu") -> HITL pending proposal
    let voice_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/voice-command")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "transcript": "tuku keju 200 gr 22 ewu",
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
    assert_eq!(voice_json["intent"], "purchase");
    assert_eq!(voice_json["executed"], false);
    assert_eq!(voice_json["proposal"]["status"], "pending");
    let proposal_id = voice_json["proposal"]["id"].as_str().unwrap().to_string();

    // Stock must remain unchanged before Agree/Accept
    let keju_pending = json_body(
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
    assert_eq!(keju_pending, keju_before);

    // 2. User clicks Setuju / Accept -> stock increases by +200.0
    let accept_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(format!("/api/v1/pawon/ai/proposals/{proposal_id}/accept"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(accept_res.status(), StatusCode::OK);
    let accept_json = json_body(accept_res).await;
    assert_eq!(accept_json["data"]["status"], "accepted");
    let created_purchase_id = accept_json["data"]["executedEntityId"]
        .as_str()
        .unwrap()
        .to_string();

    let keju_after_accept = json_body(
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
    assert_eq!(keju_after_accept, keju_before + 200.0);

    // Double-accept must fail with 409 Conflict
    let double_accept = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(format!("/api/v1/pawon/ai/proposals/{proposal_id}/accept"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(double_accept.status(), StatusCode::CONFLICT);

    // 3. Reject proposal flow
    let sale_voice = json_body(
        app.clone()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/v1/pawon/ai/voice-command")
                    .header(header::AUTHORIZATION, format!("Bearer {token}"))
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(
                        json!({ "transcript": "payu bakpia keju 2", "autoExecute": false })
                            .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap(),
    )
    .await;
    let reject_id = sale_voice["proposal"]["id"].as_str().unwrap().to_string();

    let reject_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(format!("/api/v1/pawon/ai/proposals/{reject_id}/reject"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(reject_res.status(), StatusCode::OK);
    assert_eq!(json_body(reject_res).await["data"]["status"], "rejected");

    // 4. Scan receipt, Copilot stock query, & AI Insights
    let scan_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/scan-receipt")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "ocrHint": "Nota: beli gula 1 kg 16 ewu" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(scan_res.status(), StatusCode::OK);

    let copilot_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/ai/copilot")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "message": "Stok apa yang menipis?" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(copilot_res.status(), StatusCode::OK);
    assert_eq!(json_body(copilot_res).await["intent"], "stock_query");

    let insights_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/ai/insights")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(insights_res.status(), StatusCode::OK);
    let insights_json = json_body(insights_res).await;
    let score = insights_json["data"]["businessScore"].as_i64().unwrap();
    assert!((40..=100).contains(&score));

    // 5. Notifications & Reminders CRUD + Trigger
    let rem_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/reminders")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "title": "Cek Oven Sore",
                        "scheduleHhmm": "16:30",
                        "frequency": "harian",
                        "reminderType": "evaluasi"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rem_res.status(), StatusCode::OK);
    let rem_id = json_body(rem_res).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let trig_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri(format!("/api/v1/pawon/reminders/{rem_id}/trigger"))
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(trig_res.status(), StatusCode::OK);
    let notif_id = json_body(trig_res).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let notif_list = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/notifications?page=1&limit=10")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(notif_list.status(), StatusCode::OK);
    assert!(json_body(notif_list).await["total"].as_i64().unwrap() >= 3);

    // Cleanup test mutations
    for (method, uri) in [
        (
            Method::DELETE,
            format!("/api/v1/pawon/purchases/{created_purchase_id}"),
        ),
        (Method::DELETE, format!("/api/v1/pawon/reminders/{rem_id}")),
        (
            Method::DELETE,
            format!("/api/v1/pawon/notifications/{notif_id}"),
        ),
    ] {
        let del = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(method)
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
