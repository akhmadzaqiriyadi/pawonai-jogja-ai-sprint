# PawonAI — Notes Rancangan Dashboard Admin, Simulator & Next Steps

> Status: **PLAN / NOTES ONLY** (belum dieksekusi)

## 1. Status Backend Saat Ini (`main` / `ea1a73b`)
- **Full CRUD & Operasional:** Auth PIN, Store Profile, Demo Clock, Activity Logs, Categories, Suppliers, Ingredients & Stock, Products & BOM HPP, Shopping Items, Purchases, Orders, Sales (POS) + pagination & filters.
- **AI & Real-Time:** Voice Command Jawa/Indonesia, Scan Nota, Copilot (multi-turn `history[]`), HITL Agree/Reject (`/ai/proposals`), RAG Knowledge Base (`knowledge_chunks` + `citations`), Out-of-Scope & Clarification Guardrails, Feedback Loop (`/ai/feedback`), POS AI Upsell (`/ai/pos-suggest`), Analytics & Menu Engineering Matrix (`/analytics/report`), Notifications, Cron Reminders, dan WebSocket (`/ws`).
- **Production VPS:** `CI` dan `Deploy to VPS` sudah hijau; `GEMINI_API_KEY` aktif di `.env` VPS.

---

## 2. Rancangan Dashboard Admin & Demo Simulator (Next Step)

### A. Simulator Jam Operasional (Pagi / Siang / Sore / Malam / Live WIB)
- Kontrol cepat di UI Admin (`05:30 Pagi`, `12:30 Siang`, `18:00 Sore`, `20:30 Malam`, `Live WIB`) via `GET/PATCH /api/v1/pawon/demo-clock`.
- Saat jam simulasi diubah, dashboard otomatis menampilkan insight & trigger reminder yang sesuai dengan fase operasional harian:
  - **Pagi (`05:30`):** Cek daftar belanja & kulakan bahan menipis.
  - **Siang (`12:30`):** Jam ramai Kasir POS & AI Upsell (`POST /ai/pos-suggest`).
  - **Sore (`18:00`):** Cek stok kritis & pesanan masuk.
  - **Malam (`20:30`):** Tutup buku, profit harian, & Menu Engineering Matrix (`GET /analytics/report`).

### B. Buat Toko Baru & Store Switcher (Multi-Store / Template UMKM)
- Saat ini `store_profiles` masih menggunakan 1 toko singleton (`STORE_SINGLETON_ID`).
- Rencana pengembangan:
  1. Endpoint Admin: `GET/POST /api/v1/pawon/admin/stores` dan `POST /api/v1/pawon/admin/stores/{id}/activate`.
  2. Pilihan **Template Seed** saat membuat toko baru:
     - *Bakpia Pathok Jogja* (default)
     - *Angkringan / Wedangan*
     - *Warung Gudeg*
     - *Toko Kosong (0 data)*
  3. Tombol **Reset Data Demo** untuk mengembalikan kondisi awal sebelum demo juri.

### C. Panel Audit AI, RAG & Feedback
- Manajemen `knowledge_chunks` (tambah/edit artikel HPP, resep, dan standar margin langsung dari Admin UI).
- Monitoring `ai_feedback` (👍 / 👎 + catatan koreksi user), `ai_action_proposals` (`pending` / `accepted` / `rejected`), dan `activity_logs`.

### D. Integrasi Frontend (`frontend/` — Next.js 16 + Bun)
- Menghubungkan halaman operasional (Bahan & HPP, Belanja/Kulakan, Orders, Kasir POS + AI Upsell), AI Copilot (multi-turn `history[]`, `citations`, tombol Agree/Reject, 👍/👎 feedback), Analytics (Menu Engineering Matrix), serta Dashboard Admin Simulator.
