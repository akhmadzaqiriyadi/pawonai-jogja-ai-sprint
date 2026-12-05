# Arsitektur Sistem — PawonAI

Dokumen ini menjelaskan arsitektur teknis monorepo **PawonAI** agar seluruh tim (Frontend, Backend, dan AI/Product) memiliki pemahaman yang seragam.

## 1. Gambaran Umum

```mermaid
flowchart LR
    User["Pelaku UMKM (Mobile / Web)"] --> FE["Frontend: Next.js 16 (:3001)"]
    FE -- "REST /api/v1/* & WS" --> BE["Backend: Rust Axum (:8080)"]
    BE -- "SQLx (Parameterized)" --> DB[("PostgreSQL")]
    BE -- "HTTPS API" --> AI["Gemini 2.5 Flash"]
```

- **Frontend (`frontend/`)** bertindak sebagai antarmuka mobile-first (PWA), mengelola cache server state via **React Query**, form validasi via **React Hook Form + Zod**, dan UI state lokal via **Zustand**.
- **Backend (`backend/`)** bertindak sebagai API server berkinerja tinggi berbasis **Rust Axum 0.8**, melayani REST API (`/api/v1/*`), dokumentasi **Scalar OpenAPI** (`/docs`), integrasi **PostgreSQL (SQLx)**, dan **Gemini AI**.

## 2. Tech Stack

| Layer | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16.4.6 + React 19.3 + TypeScript | App Router, `output: "standalone"`, rewrite `/api/v1/*` ke backend |
| **State & Form** | `@tanstack/react-query`, `zustand`, `react-hook-form`, `zod` | Optimistic UI & validasi skema ketat |
| **UI & Visual** | `@base-ui/react`, `@stylexjs/stylex`, `gsap`, `recharts` | Styling & animasi ringan tanpa bloat |
| **Backend** | Rust (Edition 2024), Axum 0.8, Tokio | Async HTTP server dengan `unsafe_code = "forbid"` |
| **Database** | PostgreSQL + SQLx 0.8 | Migrasi SQL di `backend/migrations/` |
| **API Docs** | `utoipa` + `utoipa-scalar` | OpenAPI 3.1 interaktif di `/docs` |
| **Package Manager** | `bun` (FE) & `cargo` (BE) | Wajib `bun`/`bunx` untuk seluruh script JS/TS |

## 3. Port & Routing Lokal

- **Frontend Dev:** `http://localhost:3001`
  - Next.js `next.config.ts` otomatis me-rewrite `/api/v1/:path*` dan `/health/:path*` ke `BACKEND_URL` (default `http://127.0.0.1:8080`).
- **Backend Dev:** `http://127.0.0.1:8080`
  - Health Check: `GET /health` & `GET /api/v1/health`
  - API Docs (Scalar): `GET /docs`

## 4. Struktur Folder Saat Ini (Boilerplate Awal)

### `backend/src/`
- `main.rs` — Entry point server, setup `CorsLayer`, `TraceLayer`, `RequestId`, `TimeoutLayer`, dan integration tests.
- `config.rs` — Loader environment variables (`AppConfig::from_env`).
- `state.rs` — `AppState` (`Option<PgPool>`, `reqwest::Client`, `AppConfig`).
- `error.rs` — Enum `AppError` yang otomatis memetakan error ke HTTP status + JSON `ErrorResponse`.
- `docs.rs` — Definisi `ApiDoc` untuk Scalar OpenAPI.
- `routes/` — Router per domain (saat ini `health.rs`).

### `frontend/src/`
- `app/layout.tsx` — Root layout + `QueryProvider`.
- `app/page.tsx` — Halaman awal & pengecekan koneksi live ke `/api/v1/health`.
- `app/globals.css` — Base CSS reset & font variables.
- `components/QueryProvider.tsx` — Setup `QueryClientProvider`.
- `lib/api.ts` & `lib/api.test.ts` — Helper fetch API & unit test `bun test`.
