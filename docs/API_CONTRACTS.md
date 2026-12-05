# Kontrak API & Standar Integrasi — PawonAI

Dokumen ini menjadi acuan bersama antara tim Frontend dan Backend untuk desain endpoint REST API.

## 1. Konvensi Umum
- **Base Prefix:** `/api/v1`
- **Format Payload:** `application/json` dengan penamaan field **`camelCase`** (`unitPrice`, `minThreshold`, `createdAt`).
- **OpenAPI / Scalar UI:** Tersedia otomatis di `GET /docs` (`http://127.0.0.1:8080/docs`). Setiap endpoint wajib menyertakan schema response di `utoipa` agar preview Scalar lengkap.

## 2. Format Response Standar

### Sukses
```json
{
  "success": true,
  "service": "pawon-ai-be",
  "status": "ok",
  "database": "not_configured",
  "version": "0.1.0",
  "timestamp": "2026-12-05T02:35:00Z"
}
```

### Error (`ErrorResponse` di `backend/src/error.rs`)
```json
{
  "success": false,
  "error": "Resource not found"
}
```

## 3. Endpoint Aktif Saat Ini (Boilerplate v0.1.0)

| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check singkat service & status koneksi DB |
| `GET` | `/api/v1/health` | Health check API v1 (terdokumentasi di Scalar `/docs`) |
| `GET` | `/docs` | Dokumentasi interaktif Scalar OpenAPI |

## 4. Roadmap Modul Sprint (Tahap Berikutnya)
Modul-modul berikut akan dibangun bertahap di atas boilerplate ini:
1. **Auth & Store Profile:** Login PIN warung & profil toko.
2. **Master Bahan, Stok, & Kategori:** CRUD bahan baku, threshold stok menipis, dan kategori menu.
3. **Menu & Kalkulator HPP (BOM):** Resep menu, perhitungan HPP otomatis, & target margin.
4. **Supplier & Belanja:** Daftar belanja pasar, estimasi modal, & draft pesan WhatsApp.
5. **Kasir POS & Laporan:** Catat penjualan, potong stok otomatis, & ringkasan omzet/profit.
6. **PawonAI Multimodal:** Scan nota belanja & perintah suara Bahasa Indonesia/Jawa via Gemini.
