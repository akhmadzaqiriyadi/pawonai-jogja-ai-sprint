# PawonAI Monorepo — AI Agent & Engineering Rules

Dokumen ini adalah panduan wajib bagi seluruh AI coding agent dan developer yang bekerja di monorepo **PawonAI (Jogja AI Innovation Sprint 2026)**.

## 1. Struktur Monorepo
- `frontend/` — Next.js 16 App Router (React 19, TypeScript, React Query, Zustand, React Hook Form + Zod, StyleX, GSAP, Recharts).
- `backend/` — Rust Axum 0.8 API (Tokio, SQLx PostgreSQL, Tower-HTTP, Utoipa + Scalar OpenAPI).
- `docs/` — Dokumentasi arsitektur, panduan development tim, dan kontrak API.

## 2. Aturan Mutlak (Hard Boundaries)
1. **Package Manager Frontend WAJIB `bun` / `bunx`**:
   - Dilarang menggunakan `npm`, `yarn`, `pnpm`, atau `npx`.
   - Install dependency: `cd frontend && bun add <pkg>` (atau `bun install --offline` bila offline).
2. **Keamanan Git & Aturan Branch (WAJIB)**:
   - **Dilarang direct commit/push ke `main`** untuk pengerjaan fitur/bugfix — wajib buat branch terpisah sesuai konvensi:
     - Fitur: `feat/<nama-fitur>` (contoh: `feat/auth-pin`, `feat/kasir-pos`)
     - Bugfix: `fix/<nama-bug>` (contoh: `fix/hpp-rounding`)
     - Docs/CI: `docs/<topik>` atau `ci/<topik>`
   - Semua perubahan masuk ke `main` melalui **Pull Request (PR)** setelah CI hijau. Setiap merge ke `main` otomatis men-trigger deploy ke VPS.
   - Jangan pernah menjalankan `git commit` atau `git push` otomatis tanpa instruksi eksplisit dari pemilik repo.
   - Gunakan format Conventional Commits (`feat(fe): ...`, `fix(be): ...`, `docs: ...`, `ci: ...`).
3. **Zero Unsafe & Zero Secret Leak**:
   - Backend Rust menerapkan `unsafe_code = "forbid"` di `Cargo.toml`.
   - Jangan pernah menyimpan API key (`GEMINI_API_KEY`, DB credentials, token) ke dalam kode atau file yang di-commit. Gunakan `.env` (yang sudah di-ignore oleh `.gitignore`) dan catat variabelnya di `.env.example`.

## 3. Standar Backend (`backend/` — Rust Axum)
- **Struktur Modul**:
  - `src/config.rs` — Konfigurasi environment (`AppConfig`).
  - `src/state.rs` — Shared `AppState` (DB pool, HTTP client, config).
  - `src/error.rs` — Centralized `AppError` & `ErrorResponse`.
  - `src/routes/` — Definisi route & handler per domain.
  - `src/docs.rs` — Registrasi OpenAPI (`utoipa::OpenApi`) untuk Scalar (`/docs`).
- **Kontrak & Keamanan**:
  - Semua response JSON menggunakan `#[serde(rename_all = "camelCase")]`.
  - Semua query SQL wajib menggunakan parameterized query (`sqlx::query!` / `sqlx::query_as` / bind `$1, $2`), dilarang string interpolation untuk input user.
  - Setiap endpoint baru wajib memiliki anotasi `#[utoipa::path(...)]` dan terdaftar di `docs.rs` lengkap dengan schema body/response agar Scalar (`/docs`) tidak menampilkan `No Body`.
- **Verifikasi Wajib Sebelum Selesai**:
  ```bash
  cd backend
  cargo fmt --all -- --check
  cargo clippy --offline --all-targets -- -D warnings
  cargo test --offline
  ```

## 4. Standar Frontend (`frontend/` — Next.js 16)
- **Konvensi Kode**:
  - Gunakan TypeScript `strict: true` — hindari `any`.
  - Server state dikelola lewat `@tanstack/react-query`; UI state lokal lewat `zustand`.
  - Form & validasi menggunakan `react-hook-form` + `zod` (`@hookform/resolvers/zod`).
  - Helper API & URL resolver terpusat di `src/lib/api.ts` (gunakan `NEXT_PUBLIC_API_URL` atau Next.js rewrite `/api/v1/*`).
- **Zero Mock Data di Production UI**:
  - Jangan menaruh angka dummy statis sebagai data bisnis asli; hubungkan ke API backend atau tampilkan empty state yang jujur.
- **Verifikasi Wajib Sebelum Selesai**:
  ```bash
  cd frontend
  bunx next typegen
  bunx tsc --noEmit
  bun run lint
  bun test
  bun run build
  ```

## 5. Prinsip Pengerjaan
- **Root-Cause First**: Untuk bugfix, telusuri akar masalah dari payload hingga database/handler, jangan sekadar menambal symptom.
- **Behavioral Testing**: Jangan mengklaim selesai hanya karena lolos kompilasi (`tsc` / `cargo check`). Wajib ada unit/integration test dengan assertion nyata (`expect(...)` / `assert_eq!(...)`).
- **Update Dokumentasi**: Setiap menambah modul, endpoint, atau env variable baru, perbarui `.env.example` dan dokumen terkait di `docs/`.
