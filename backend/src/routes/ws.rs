use std::time::Duration;

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use hyper::upgrade::Upgraded;
use hyper_util::rt::TokioIo;
use sha1_smol::Sha1;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use crate::state::AppState;

const WS_GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

pub fn compute_rfc6455_accept_key(client_key: &str) -> String {
    let mut hasher = Sha1::new();
    hasher.update(client_key.trim().as_bytes());
    hasher.update(WS_GUID.as_bytes());
    BASE64.encode(hasher.digest().bytes())
}

fn encode_ws_frame(opcode: u8, payload: &[u8]) -> Vec<u8> {
    let mut frame = Vec::with_capacity(payload.len() + 10);
    frame.push(0x80 | (opcode & 0x0F));
    let len = payload.len();
    if len <= 125 {
        frame.push(len as u8);
    } else if len <= 65535 {
        frame.push(126);
        frame.extend_from_slice(&(len as u16).to_be_bytes());
    } else {
        frame.push(127);
        frame.extend_from_slice(&(len as u64).to_be_bytes());
    }
    frame.extend_from_slice(payload);
    frame
}

async fn handle_ws_connection(upgraded: Upgraded, state: AppState) {
    let mut io = TokioIo::new(upgraded);
    let mut rx = state.realtime_tx.subscribe();
    let mut ping_interval = tokio::time::interval(Duration::from_secs(25));
    let mut read_buf = [0u8; 512];

    loop {
        tokio::select! {
            _ = ping_interval.tick() => {
                let ping = encode_ws_frame(0x09, b"ping");
                if io.write_all(&ping).await.is_err() {
                    break;
                }
            }
            msg = rx.recv() => {
                match msg {
                    Ok(event) => {
                        if let Ok(json_str) = serde_json::to_string(&event) {
                            let frame = encode_ws_frame(0x01, json_str.as_bytes());
                            if io.write_all(&frame).await.is_err() {
                                break;
                            }
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(_) => break,
                }
            }
            read_res = io.read(&mut read_buf) => {
                match read_res {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        // Respond to client Ping (opcode 0x09) or close on Close (0x08)
                        let opcode = read_buf[0] & 0x0F;
                        if opcode == 0x08 {
                            let close = encode_ws_frame(0x08, &[]);
                            let _ = io.write_all(&close).await;
                            break;
                        } else if opcode == 0x09 && n >= 2 {
                            let pong = encode_ws_frame(0x0A, &[]);
                            if io.write_all(&pong).await.is_err() {
                                break;
                            }
                        }
                    }
                }
            }
        }
    }
}

/// Real-time RFC 6455 WebSocket endpoint for live notifications and query invalidations.
pub async fn ws_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    req: axum::extract::Request,
) -> Response {
    let key = match headers
        .get("sec-websocket-key")
        .and_then(|v| v.to_str().ok())
    {
        Some(k) if !k.trim().is_empty() => k.to_string(),
        _ => return (StatusCode::BAD_REQUEST, "Missing Sec-WebSocket-Key").into_response(),
    };

    let accept_key = compute_rfc6455_accept_key(&key);
    tokio::spawn(async move {
        if let Ok(upgraded) = hyper::upgrade::on(req).await {
            handle_ws_connection(upgraded, state).await;
        }
    });

    Response::builder()
        .status(StatusCode::SWITCHING_PROTOCOLS)
        .header(header::UPGRADE, "websocket")
        .header(header::CONNECTION, "Upgrade")
        .header("Sec-WebSocket-Accept", accept_key)
        .body(axum::body::Body::empty())
        .unwrap()
        .into_response()
}
