# PawonAI — Asisten Dapur & Margin UMKM Jogja

Monorepo resmi untuk **Jogja AI Innovation Sprint 2026**, dibangun dari nol dengan arsitektur **Next.js 16 (Frontend)** + **Rust Axum (Backend)**.

## Struktur Proyek

```text
pawonai-jogja-ai-sprint/
├── AGENTS.md                 # Aturan engineering & AI agent monorepo
├── GEMINI.md                 # Pointer aturan untuk Gemini/Antigravity agent
├── Makefile                  # Shortcut dev, test, lint, dan build
├── docs/
│   ├── ARCHITECTURE.md       # Arsitektur sistem, stack, dan alur data
│   ├── DEVELOPMENT_GUIDE.md  # Panduan setup lokal & workflow tim
│   └── API_CONTRACTS.md      # Konvensi API, OpenAPI/Scalar, & roadmap endpoint
├── backend/                  # Rust Axum 0.8 API (Port 8080)
│   ├── Cargo.toml
│   ├── .env.example
│   ├── migrations/
│   └── src/
└── frontend/                 # Next.js 16 App Router (Port 3001)
    ├── package.json
    ├── .env.example
    └── src/
```

## Quick Start

### 1. Jalankan Backend (`http://127.0.0.1:8080`)
```bash
cp backend/.env.example backend/.env
make dev-be
```
Dokumentasi API interaktif (Scalar) tersedia di: `http://127.0.0.1:8080/docs`.

### 2. Jalankan Frontend (`http://localhost:3001`)
```bash
cp frontend/.env.example frontend/.env.local
cd frontend && bun install
make dev-fe
```

### 3. Jalankan Semua Verifikasi (FE + BE)
```bash
make check
```

## Environment Live & Workflow Branch

- **Frontend Live:** `https://pawon-sprint.uchfastlab.it.com`
- **Backend API:** `https://api-pawon-sprint.uchfastlab.it.com` ([Scalar Docs](https://api-pawon-sprint.uchfastlab.it.com/docs) · [Health](https://api-pawon-sprint.uchfastlab.it.com/health))
- **Aturan Branch:** Dilarang direct push ke `main` untuk fitur/bugfix — wajib buat branch terpisah (`feat/<nama>`, `fix/<nama>`) dan merge lewat **Pull Request** setelah CI hijau.

## Dokumentasi Tim
- Baca **[AGENTS.md](./AGENTS.md)** untuk standar kode, aturan package manager (`bun`), dan checklist verifikasi.
- Baca **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** untuk memahami gambaran besar sistem.
- Baca **[docs/USER_FLOW.md](./docs/USER_FLOW.md)** untuk alur harian Pagi–Siang–Sore–Malam & Demo Time Simulator.
- Baca **[docs/DEVELOPMENT_GUIDE.md](./docs/DEVELOPMENT_GUIDE.md)** untuk panduan kerja harian tim FE & BE.
- Baca **[docs/API_CONTRACTS.md](./docs/API_CONTRACTS.md)** untuk kontrak request/response API.
- Baca **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)** untuk setup CI/CD & auto-deploy ke VPS.
