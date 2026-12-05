use axum::{
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use pawon_ai_be::{build_app, config::AppConfig, routes, state::AppState};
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

#[tokio::test]
async fn health_endpoint_returns_ok_json() {
    let app = build_app(test_state(None));
    let response = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(json["success"], true);
    assert_eq!(json["service"], "pawon-ai-be");
    assert_eq!(json["status"], "ok");
    assert_eq!(json["database"], "not_configured");
    assert_eq!(json["redis"], "not_configured");
}

#[tokio::test]
async fn api_v1_health_endpoint_returns_ok_json() {
    let app = build_app(test_state(None));
    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(json["success"], true);
    assert_eq!(json["status"], "ok");
}

#[tokio::test]
async fn openapi_docs_endpoint_serves_html() {
    let app = build_app(test_state(None));
    let response = app
        .oneshot(Request::builder().uri("/docs").body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
}

#[test]
fn demo_clock_parses_and_classifies_wib_periods() {
    assert_eq!(
        routes::store::parse_hhmm("5:30").unwrap(),
        (5, 30, "05:30".to_string())
    );
    assert!(routes::store::parse_hhmm("25:00").is_err());
    assert_eq!(routes::store::classify_wib_period(5), ("pagi", "Halo Pagi"));
    assert_eq!(
        routes::store::classify_wib_period(12),
        ("siang", "Halo Siang")
    );
    assert_eq!(
        routes::store::classify_wib_period(18),
        ("sore", "Halo Sore")
    );
    assert_eq!(
        routes::store::classify_wib_period(20),
        ("malam", "Halo Malam")
    );
}

#[tokio::test]
async fn auth_store_demo_clock_and_activity_logs_flow() {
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

    // 1. Login with default seeded owner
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
    assert_eq!(login_json["user"]["fullName"], "Bu Sari");

    // 1b. Invalid PIN returns 401
    let bad_login = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/auth/login")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "phone": "081227009988", "pin": "000000" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(bad_login.status(), StatusCode::UNAUTHORIZED);

    // 1c. GET & PATCH /auth/me
    let me_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/auth/me")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(me_res.status(), StatusCode::OK);

    let patch_me_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/auth/me")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "fullName": "Bu Sari" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_me_res.status(), StatusCode::OK);

    // 1d. GET & PATCH /store-profile
    let store_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/store-profile")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(store_res.status(), StatusCode::OK);

    let patch_store_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/store-profile")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "targetMarginPct": 35.0 }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_store_res.status(), StatusCode::OK);

    // 2. Set demo clock to 05:30 (Pagi) & verify GET /demo-clock + 400 on invalid HH:MM
    let clock_res = app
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
    assert_eq!(clock_res.status(), StatusCode::OK);
    let clock_json: Value =
        serde_json::from_slice(&clock_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(clock_json["data"]["period"], "pagi");
    assert_eq!(clock_json["data"]["greeting"], "Halo Pagi");
    assert_eq!(clock_json["data"]["isSimulated"], true);

    let get_clock_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/demo-clock")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(get_clock_res.status(), StatusCode::OK);

    let bad_clock = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::PATCH)
                .uri("/api/v1/pawon/demo-clock")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "demoTimeOverride": "99:99" }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(bad_clock.status(), StatusCode::BAD_REQUEST);

    // 3. Reset demo clock back to Live WIB (null)
    let reset_res = app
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
    assert_eq!(reset_res.status(), StatusCode::OK);
    let reset_json: Value =
        serde_json::from_slice(&reset_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(reset_json["data"]["isSimulated"], false);

    // 4. Activity logs contain login & demo clock entries
    let logs_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/activity-logs?type=sistem&limit=10")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(logs_res.status(), StatusCode::OK);
    let logs_json: Value =
        serde_json::from_slice(&logs_res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(logs_json["total"].as_i64().unwrap() >= 2);

    // 5. Logout revokes token
    let logout_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/v1/pawon/auth/logout")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(logout_res.status(), StatusCode::OK);

    let me_after = app
        .oneshot(
            Request::builder()
                .uri("/api/v1/pawon/auth/me")
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(me_after.status(), StatusCode::UNAUTHORIZED);
}
