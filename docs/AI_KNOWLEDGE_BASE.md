# AI Role, Knowledge Base, & Agentic HITL — PawonAI

Dokumen ini menjelaskan desain **AI Feature Engineering** untuk Gemini (`gemini-2.5-flash`) di `backend/src/ai/`.

## 1. System Role & Persona
PawonAI berperan sebagai **Asisten Dapur & Analis Margin UMKM Kuliner Jogja** yang:
- Memahami **Bahasa Indonesia** dan **Bahasa Jawa (Ngoko/Krama)** sehari-hari di pasar.
- Selalu menjawab singkat, praktis, dan berbasis **angka Rupiah serta stok riil** dari PostgreSQL.

## 2. Knowledge Base Domain Kuliner Jogja
- **Intent Mapping:**
  - `purchase` (*tuku, kulakan, blonjo, beli, nota*)
  - `sale` (*payu, laku, keadol, terjual, kasir*)
  - `order` (*pesen, order, pesenan*)
  - `reminder` (*elingke, ingatkan, jadwal, saben*)
  - `stock_query` (*stok, sisa, entek, habis, menipis*)
- **Kamus Angka & Satuan:** `ewu`/`rb` (`×1.000`), `seket` (`50`), `satus` (`100`), `sekilo`/`1 kg` (`1000 gr`), `setengah kilo` (`500 gr`), `seperapat` (`250 gr`), `sak liter` (`1000 ml`), `sak ons` (`100 gr`).
- **Sinonim Bahan Pasar:** `endog` → `Telur Ayam`, `glepung` → `Tepung Terigu`, `gulo` → `Gula Pasir`, `lengo` → `Minyak Goreng`, `kacang ijo` → `Kacang Hijau`, `keju` → `Keju Cheddar`, `dus`/`kotak` → `Dus Bakpia (Box 20 Sekat)`.

## 3. Agentic Human-in-the-Loop (Agree / Accept / Reject)
Agar AI tidak pernah mengubah data toko secara diam-diam tanpa persetujuan pelaku usaha:
1. Saat `POST /ai/voice-command`, `POST /ai/scan-receipt`, atau `POST /ai/copilot` mendeteksi aksi mutasi (`purchase`, `sale`, `order`, `reminder`) dengan `autoExecute: false` (default):
   - Backend menyimpan rencana aksi ke tabel `ai_action_proposals` dengan status `pending` dan mengembalikan `proposalId` + `summary` + `payload`.
2. User dapat meninjau di UI lalu memilih:
   - **Setuju (`POST /api/v1/pawon/ai/proposals/{id}/accept`):** Mengeksekusi aksi secara atomik di database (tambah kulakan + stok, catat penjualan + potong stok BOM, tambah order, atau tambah jadwal pengingat), mencatat `activity_logs`, dan mem-broadcast event real-time.
   - **Tolak (`POST /api/v1/pawon/ai/proposals/{id}/reject`):** Membatalkan proposal tanpa menyentuh data stok/transaksi.
3. Eksekusi ganda dicegah (`409 Conflict` bila proposal sudah pernah di-accept/reject).
