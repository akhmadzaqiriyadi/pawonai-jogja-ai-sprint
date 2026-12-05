# User Flow Harian & Simulasi Demo 7 Menit — PawonAI

Dokumen ini menjelaskan alur operasional harian Pelaku Usaha UMKM (**1 Role**) dari **Pagi → Siang → Sore → Malam**, sekaligus fitur **Demo Time Simulator** untuk presentasi sprint (7 menit presentasi + 5 menit Q&A).

---

## 1. Alur Operasional Harian (Pagi → Siang → Sore → Malam)

```mermaid
flowchart LR
    Pagi["🌅 Pagi (05.00–09.00)\nPengingat & Kulakan"] --> Siang["☀️ Siang (09.00–15.00)\nKasir POS & Pesanan"]
    Siang --> Sore["🌇 Sore (15.00–18.30)\nCek Stok & Koreksi"]
    Sore --> Malam["🌙 Malam (18.30–21.00)\nTutup Warung & Laporan"]
```

### 🌅 Pagi (05.00–09.00) — Persiapan & Kulakan Pasar
- **Pengingat Belanja (`05:30`):** Sistem mengirim notifikasi daftar bahan yang stoknya menipis (`stock <= minThreshold`) beserta estimasi modal belanja.
- **Daftar Belanja & WA Supplier:** Pelaku usaha membuka daftar belanja, memilih supplier langganan, dan mengirim **Draft WA** ke pedagang pasar.
- **Catat Kulakan (Scan Nota / Suara AI):** Pelaku usaha memfoto nota belanja atau merekam suara Bahasa Indonesia/Jawa (*"tuku endog 30 butir 60rb"*). Stok bahan bertambah otomatis, harga satuan terbaru (`lastUnitPrice`) tersimpan, dan sistem memberi peringatan bila harga bahan naik.
- **Cek Dampak HPP:** Jika harga bahan naik, HPP dan margin menu otomatis terhitung ulang.

### ☀️ Siang (09.00–15.00) — Operasional Jualan & Kasir
- **Pesanan Masuk:** Mencatat pesanan WA/pelanggan (nama pemesan, menu, qty, catatan).
- **Kasir POS Cepat:** Tap menu terjual untuk menghitung omzet, HPP, dan estimasi profit bersih (dilengkapi mode privasi sembunyikan profit di depan pembeli), sekaligus **memotong stok bahan baku otomatis** sesuai resep (BOM).
- **Notifikasi Stok Menipis Real-Time:** Bila ada bahan yang langsung menyentuh batas minimum setelah transaksi, alert langsung muncul.

### 🌇 Sore (15.00–18.30) — Cek Stok & Koreksi Transaksi
- **Audit Stok & Pesanan Sisa:** Memantau bahan yang hampir habis untuk persiapan belanja besok pagi dan menandai pesanan selesai.
- **Koreksi / Rekonsiliasi:** Edit atau hapus transaksi kasir, order, atau nota belanja bila ada salah input — stok bahan otomatis terekonsiliasi.
- **Evaluasi Sore (`18:00`):** Ringkasan omzet dan margin sementara.

### 🌙 Malam (18.30–21.00) — Tutup Warung & Rekap Harian
- **Pengingat Tutup Warung (`20:30`):** Notifikasi rekap tutup warung otomatis.
- **Laporan & Skor Usaha:** Menampilkan omzet, HPP, profit bersih, menu paling untung vs perlu cek harga, dan **Activity Logs** seluruh aktivitas hari itu.
- **Persiapan Belanja Besok:** Bahan menipis siap masuk daftar belanja untuk pagi berikutnya.

---

## 2. Demo Time Simulator (Untuk Presentasi Juri 7 Menit)

Agar juri dapat melihat langsung perubahan perilaku aplikasi sepanjang hari dalam satu sesi demo:
- **Backend (`demo_time_override`):** Menyimpan jam simulasi aktif (`"05:30"`, `"12:30"`, `"18:00"`, `"20:30"`, atau `null` untuk mode **Live WIB**) melalui endpoint `GET/PATCH /api/v1/pawon/demo-clock`.
- **Efek Simulasi:**
  - Mengubah konteks waktu pada sapaan UI (`Halo Pagi` / `Siang` / `Sore` / `Malam`).
  - Memicu evaluasi jadwal pengingat (`reminders`) yang sesuai dengan jam simulasi dan mendorong notifikasi real-time.
- **Kontrol di Admin/Dashboard:** Tersedia 5 tombol cepat (`🌅 Pagi 05:30`, `☀️ Siang 12:30`, `🌇 Sore 18:00`, `🌙 Malam 20:30`, `⏱️ Live WIB`) yang dapat di-toggle agar tampilan tetap bersih seperti aplikasi produksi.
