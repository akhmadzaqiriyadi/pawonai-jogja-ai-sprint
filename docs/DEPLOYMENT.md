# Panduan CI/CD, Domain Production, & Checkpoint — PawonAI

## 1. Domain & Environment Live (VPS)

| Service | URL Production | Port Container (VPS) |
| :--- | :--- | :--- |
| **Frontend (Next.js)** | `https://pawon-sprint.uchfastlab.it.com` | `3004 -> 3000` (`pawon_sprint_fe`) |
| **Backend API (Rust Axum)** | `https://api-pawon-sprint.uchfastlab.it.com` | `8084 -> 8080` (`pawon_sprint_be`) |
| **Health Check** | `https://api-pawon-sprint.uchfastlab.it.com/health` | — |
| **API Docs (Scalar)** | `https://api-pawon-sprint.uchfastlab.it.com/docs` | — |

> **Keamanan:** Repo ini bersifat **PUBLIC**. Jangan pernah menulis password, API key, atau kredensial server ke dalam file repo. Konfigurasi rahasia hanya disimpan di `.env` pada masing-masing mesin.

## 2. Alur CI & Auto-Deploy (`CI` -> `Deploy to VPS`)
- **CI (`.github/workflows/ci.yml`):** Berjalan di `ubuntu-latest` setiap `push` / `pull_request` ke `main` atau `dev`:
  - **Backend (`backend/`):** `cargo fmt --all -- --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`
  - **Frontend (`frontend/`):** `bun install --frozen-lockfile`, `bunx next typegen && bunx tsc --noEmit && bun run lint`, `bun test`, `bun run build`
- **Deploy (`.github/workflows/deploy.yml`):** Berjalan otomatis di **Self-Hosted Runner VPS** (`runs-on: self-hosted`) setelah **CI** sukses pada `push` ke `main` (menjalankan `git reset --hard origin/main` + `docker compose up -d --build --remove-orphans`).

## 3. Env File di VPS (`~/pawonai-jogja-ai-sprint/.env`)
```env
FE_PORT=3004
BE_PORT=8084
APP_ENV=production
CORS_ALLOWED_ORIGINS=https://pawon-sprint.uchfastlab.it.com
NEXT_PUBLIC_API_URL=https://api-pawon-sprint.uchfastlab.it.com
```

## 4. Checkpoint Setup (5 Des 2026)
- [x] Monorepo boilerplate FE (Next.js 16) + BE (Rust Axum 0.8) siap & terverifikasi.
- [x] Aturan tim & agent (`AGENTS.md`, `GEMINI.md`, `docs/`) lengkap, termasuk kewajiban branch terpisah + PR ke `main`.
- [x] Dockerfiles + `docker-compose.yml` + GitHub Actions CI + Self-Hosted VPS Runner aktif (`active (running)`).
- [x] Domain HTTPS (`pawon-sprint.uchfastlab.it.com` & `api-pawon-sprint.uchfastlab.it.com`) live & terverifikasi `200 OK`.
- [ ] Tahap berikutnya: mulai pengembangan fitur sprint di branch `feat/*` (DB schema, Auth, Master Bahan/Stok, HPP, Kasir POS, AI).
