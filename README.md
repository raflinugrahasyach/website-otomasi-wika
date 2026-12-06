# WIKA Beton — Integrated Production & Distribution Command Center (PPB Pasuruan • Plant 2F)

Prototipe aplikasi web terpusat, mobile-first, dan real-time untuk mendigitalisasi alur kerja produksi & distribusi **PT Wijaya Karya Beton Tbk — Pabrik Produk Beton (PPB) Pasuruan (Kode Pabrik: 2F)**.

Menggantikan:
1. **Form P-2 kertas manual** (`scan0008.jpg.jpeg`) → Modul Input Produksi Harian Digital (`/produksi`) dengan draft auto-save, persetujuan 3 tingkat (`KKR → Ass. Kasi Prod → Kasi Produksi`), dan cetak A4 Landscape.
2. **Excel distribusi harian lokal** (`MG 44.2026 AKTIF & TITIPAN`) → Modul Input Distribusi & Ritase Harian (`/distribusi`) dengan builder Rit 1–21+, validasi stok aktif/titipan, dan matriks harian.
3. **Workbook ADPROD 38 sheet** (`MG.44.26.SELASA`) → Executive Command Center (`/`) + Master Pesanan SPPrB Auto-Classifier & Stock Titipan BAT Aging (`/pesanan`) + Google Sheets Auto-Sync & Excel Export (`/integrasi`).

---

## 1. Jalankan Secara Lokal (Zero-Friction Demo)

Aplikasi langsung bekerja **100% out-of-the-box** dengan data asli PPB Pasuruan (Minggu 44 / Nov 2026) yang sudah diparsing ke `src/data/wika-pasuruan-seed.json` dan disimpan secara persisten pada `.data/wika-store.json`.

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

Untuk mem-parsing ulang file Excel sumber (`MG.44.26.SELASA. 24 - 11 - 2026.xlsx` & `MG 44.2026 (AKTIF & TITIPAN ).xlsx`):

```bash
npm run seed
```

---

## 2. Menghubungkan Live Supabase (PostgreSQL + Realtime)

1. Buat project baru di [Supabase](https://supabase.com/).
2. Buka **SQL Editor** di dashboard Supabase, salin dan jalankan seluruh isi file [`supabase/schema.sql`](./supabase/schema.sql).
3. Salin `.env.example` menjadi `.env.local` dan isi kredensial Supabase:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   ```
4. Isi database dengan data asli PPB Pasuruan:
   ```bash
   npm run seed:supabase
   ```
5. Restart server (`npm run dev`). Data Access Layer (`src/lib/data-service.ts`) otomatis beralih dari Local Store ke Supabase PostgreSQL + Realtime.

---

## 3. Menghubungkan Google Sheets Auto-Sync

1. Buat **Service Account** di Google Cloud Console, aktifkan **Google Sheets API**, dan buat JSON Key.
2. Tambahkan ke `.env.local`:
   ```env
   GOOGLE_SERVICE_ACCOUNT_EMAIL=wika-sync@<project>.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   GOOGLE_SPREADSHEET_ID=<spreadsheet-id-dari-url>
   ```
3. Bagikan (*Share*) Google Spreadsheet target ke alamat `GOOGLE_SERVICE_ACCOUNT_EMAIL` dengan izin **Editor**.
4. Buka menu **Integrasi & Export** (`/integrasi`) untuk mengatur Auto-Sync, memeriksa status koneksi, atau menekan **Sync Now**.

---

## 4. Mode Tampilan Demo (Perspective Switcher)

Di pojok kanan atas terdapat pemilih **Mode Tampilan Demo** tanpa dinding login:
- `Semua Modul (Full System)` — akses penuh ke seluruh modul.
- `Lapangan: Operator P-2 (Mobile View)` — tampilan mobile 480px khusus KKR / Koordinator Jalur.
- `Lapangan: Tim Distribusi` — fokus input ritase & stok aktif/titipan.
- `Eksekutif: Manajer & ADPROD` — fokus monitoring, persetujuan P-2, ekspor Excel & sinkronisasi.
