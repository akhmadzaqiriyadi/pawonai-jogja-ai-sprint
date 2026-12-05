# Panduan Development Tim — PawonAI

Panduan praktis untuk setup lokal, workflow harian, dan cara menambah fitur baru di `frontend/` maupun `backend/`.

## 1. Prasyarat Lokal
- **Rust & Cargo** (`rustc 1.85+` / Edition 2024)
- **Bun** (`bun 1.3+`) — *jangan gunakan npm/yarn/pnpm/npx*
- **PostgreSQL** (opsional untuk boilerplate awal; wajib saat fitur database mulai aktif)

## 2. Setup Awal (Sekali Saja)

```bash
# 1. Setup env backend
cp backend/.env.example backend/.env

# 2. Setup env frontend & install dependency
cp frontend/.env.example frontend/.env.local
cd frontend && bun install
```

## 3. Menjalankan Server Lokal

Buka 2 terminal terpisah:
- **Terminal 1 (Backend):** `make dev-be` → berjalan di `http://127.0.0.1:8080`
- **Terminal 2 (Frontend):** `make dev-fe` → berjalan di `http://localhost:3001`

Cek halaman utama di `http://localhost:3001` dan klik **"Cek Koneksi Backend"** untuk memastikan FE ↔ BE terhubung.

## 4. Cara Menambah Fitur Baru

### A. Menambah Endpoint di Backend (`backend/`)
1. Buat atau edit modul di `backend/src/routes/<domain>.rs`.
2. Gunakan `#[serde(rename_all = "camelCase")]` pada struct request/response.
3. Tambahkan anotasi `#[utoipa::path(...)]` pada handler dan `#[derive(ToSchema)]` pada DTO.
4. Daftarkan route di `backend/src/routes/mod.rs` dan path/schema di `backend/src/docs.rs`.
5. Tambahkan test di `#[cfg(test)]` (menggunakan `tower::ServiceExt::oneshot`).
6. Verifikasi:
   ```bash
   cd backend
   cargo fmt --all -- --check
   cargo clippy --offline --all-targets -- -D warnings
   cargo test --offline
   ```

### B. Menambah Halaman / Fitur di Frontend (`frontend/`)
1. Tambahkan fungsi fetch atau tipe data di `frontend/src/lib/` (atau buat hook React Query di `frontend/src/hooks/`).
2. Buat halaman baru di `frontend/src/app/<route>/page.tsx`.
3. Untuk form, gunakan `react-hook-form` + `zod` (`@hookform/resolvers/zod`).
4. Tambahkan unit test (`*.test.ts`) dengan assertion `expect(...)` untuk logic/helper penting.
5. Verifikasi:
   ```bash
   cd frontend
   bunx next typegen && bunx tsc --noEmit && bun run lint && bun test && bun run build
   ```

## 5. Checklist Sebelum Commit / PR
- Jalankan `make check` dari root monorepo dan pastikan seluruh step hijau.
- Pastikan tidak ada file `.env` atau credential yang ikut ter-stage di `git status`.
- Gunakan pesan commit Conventional Commits (`feat(be): ...`, `feat(fe): ...`, `fix(fe): ...`, `docs: ...`).
