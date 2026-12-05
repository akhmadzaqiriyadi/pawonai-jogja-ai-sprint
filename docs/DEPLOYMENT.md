# Panduan CI/CD & Self-Hosted Runner VPS — PawonAI

Monorepo ini menggunakan **Self-Hosted GitHub Actions Runner** yang berjalan langsung di VPS agar proses CI & deploy jauh lebih cepat (cache Cargo/Bun lokal, tanpa batas menit runner publik, dan tanpa perlu SSH hop).

## 1. Setup Self-Hosted Runner di VPS (Sekali Saja)

1. Di repo GitHub: buka **Settings → Actions → Runners → New self-hosted runner**.
2. Pilih **Linux** (`x64`).
3. Login ke VPS (`ssh root@202.65.116.13`), lalu jalankan perintah download & `./config.sh` yang ditampilkan GitHub di halaman tersebut (biasanya di `~/actions-runner`).
4. Pasang sebagai service background agar aktif terus walau terminal ditutup:
   ```bash
   cd ~/actions-runner
   sudo ./svc.sh install
   sudo ./svc.sh start
   ```
5. Pastikan di VPS sudah terpasang: **Rust (`cargo`, `rustfmt`, `clippy`)**, **Bun (`1.3.8`)**, dan **Docker + Docker Compose**.

> **Catatan:** Karena runner berjalan langsung di dalam VPS, kamu **tidak perlu** mengisi `VPS_HOST`, `VPS_USER`, atau `VPS_SSH_KEY` di GitHub Secrets!

## 2. Alur CI & Deploy Otomatis
- **CI (`.github/workflows/ci.yml`):** Jalan di `runs-on: self-hosted` setiap `push` / `pull_request` ke `main` atau `dev`.
- **Deploy (`.github/workflows/deploy.yml`):** Jalan di `runs-on: self-hosted` otomatis setelah **CI** sukses di `main` (menjalankan `git reset --hard origin/main` + `docker compose up -d --build --remove-orphans` di `$HOME/pawonai-jogja-ai-sprint`).

## 3. Env File di VPS
Buat file `.env` di dalam `$HOME/pawonai-jogja-ai-sprint/.env` di VPS:
```env
BE_PORT=8080
FE_PORT=3001
APP_ENV=production
DATABASE_URL=postgres://...
CORS_ALLOWED_ORIGINS=https://pawonai.uchfastlab.it.com
GEMINI_API_KEY=...
NEXT_PUBLIC_API_URL=https://api-pawon.uchfastlab.it.com
```
