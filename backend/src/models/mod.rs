pub mod ai_realtime;
pub mod analytics;
pub mod auth_store;
pub mod master;
pub mod operations;

pub fn clamp_pagination(page: Option<i64>, limit: Option<i64>) -> (i64, i64, i64) {
    let p = page.unwrap_or(1).max(1);
    let l = limit.unwrap_or(20).clamp(1, 100);
    let offset = (p - 1) * l;
    (p, l, offset)
}

pub fn calc_total_pages(total: i64, limit: i64) -> i64 {
    if total <= 0 {
        0
    } else {
        (total + limit - 1) / limit
    }
}

pub fn sanitize_search_pattern(raw: Option<&str>) -> Option<String> {
    raw.map(|s| s.replace(['%', '_', '\\'], "\\$&").trim().to_string())
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"))
}
