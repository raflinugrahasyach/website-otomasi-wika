-- =============================================================================
-- Migration v3: Kolom Total Rupiah & Harga Satuan untuk Transaksi MATGIS
-- Jalankan di Supabase SQL Editor agar input Pendatangan Material menyimpan
-- nilai Rupiah & Harga Satuan secara persisten.
-- =============================================================================

ALTER TABLE public.inventory_transactions
  ADD COLUMN IF NOT EXISTS total_rupiah NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS harga_satuan NUMERIC(16, 2);
# SUPER PROMPT: REVISI 5 — EXECUTIVE OVERALL DASHBOARD (`/`), FIX PDF P-2, DUAL AUTO-SYNC (MATERIAL STRATEGIS & STOCKYARD SMS) & SEARCH NPP TRACKER

Act as a Principal Full-Stack Engineer (Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Supabase PostgreSQL).
Implement ALL 4 major revisions below cleanly without breaking existing routes, caching (`DataProvider`), or the WIKA 48-week calendar (`src/lib/wika-calendar.ts`).

---

## 1. FIX DOWNLOAD PDF FORM P-2 AGAR TIDAK TERPOTONG (`/produksi`)
### Masalah:
Hasil download / cetak PDF Form P-2 saat ini terpotong di sisi kanan atau bawah karena tabel terlalu lebar / container terpotong `overflow-hidden`.
### Solusi Wajib:
- Buat/perbaiki generator PDF Form P-2 (gunakan `jspdf` + `jspdf-autotable` untuk direct `.pdf` download yang presisi, ATAU perbaiki dedicated print layout `@page { size: A4 landscape; margin: 8mm; }`):
  - **Sangat disarankan menggunakan `jspdf` + `jspdf-autotable`** (export file langsung `FORM_P2_[TANGGAL]_[JALUR].pdf` orientasi **A4 Landscape**) agar hasil 100% konsisten di semua browser/HP tanpa bergantung pada setting scale browser.
  - Pastikan seluruh kolom muat 100% dalam lebar A4 Landscape (`297mm - 16mm margin = 281mm`) dengan `word-wrap` otomatis pada kolom `Proyek` & `Type Produk`, ukuran font `8pt–9pt`, header resmi `PCP - PSR - PEP • PLANT 2F PASURUAN`, baris total `Ra`/`Ri`/`+/-`, serta blok tanda tangan (`KKR`, `Diperiksa`, `Disetujui`) yang tidak terpotong di pergantian halaman.

---

## 2. HALAMAN AWAL PASCA-LOGIN (`/`) = DASHBOARD MONITORING KESELURUHAN PABRIK
Ubah halaman `/` (`src/app/page.tsx`) yang tampil langsung setelah login dari *ERP Menu Launcher* menjadi **Dashboard Monitoring Keseluruhan Pabrik (Overall Plant Overview)** — berbeda dari `/monitoring` yang khusus *Dashboard Produksi Harian P-2*.

### A. Navigasi & Sidebar
- Karena `/` sekarang adalah dashboard utama, tampilkan sidebar (tetap bisa di-collapse/hide lewat tombol panah di tengah sisi kiri agar layar tetap bisa full-width).
- Di dalam dropdown **Monitoring** pada sidebar (`app-shell.tsx`), susun 4 item:
  1. **Monitoring Keseluruhan** $\rightarrow$ `/` (Same Tab)
  2. **Produksi Harian (Dashboard P-2)** $\rightarrow$ `/monitoring` (Same Tab)
  3. **Dashboard SMS (Stockyard)** $\rightarrow$ `https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec` (New Tab)
  4. **Material Strategis (Website)** $\rightarrow$ `https://material-strategis-wika-pasuruan.vercel.app/` (New Tab)

### B. 4 Visualisasi Utama Wajib di Halaman `/` (Agregasi Keseluruhan, Bukan Harian)
Tampilkan layout grid 2x2 yang bersih, modern, dan responsif untuk data **keseluruhan pabrik** (dengan filter opsional Tahun / Semua Periode):
1. **Card 1 — Grafik Rencana vs Realisasi (Line Chart):**
   - Visualisasi **Line Chart** (2 garis kontras: Biru untuk `Rencana / Ra` dan Hijau untuk `Realisasi / Ri` dengan titik data & tooltip interaktif) menampilkan tren progres produksi secara menyeluruh lintas minggu/periode (bukan cuma harian).
2. **Card 2 — Proporsi Produksi P-2 (Pie / Donut Chart):**
   - Pertahankan visualisasi **Pie/Donut Chart** Proporsi Produksi P-2 yang sudah ada (`TP Kotak`, `TP Bulat`, `Tiang Listrik`, `Pracetak`, plus toggle `Status Approval`) dengan cakupan data keseluruhan.
3. **Card 3 — Ketersediaan Stok Material (Bar Chart / Diagram Batang):**
   - Ambil data real-time dari `inventory_items` (kategori `MATERIAL` / MATGIS).
   - Tampilkan **Diagram Batang (Bar Chart)** stok material saat ini (Saldo Akhir) dengan filter grup/top material strategis (misal Besi/Wire/Strand/Bar, Semen/Pasir/Split, Plat/Selubung) serta highlight warna merah/oranye untuk material dengan sisa umur stok kritis (`< 5 hari` atau stok menipis).
4. **Card 4 — Stock Aktif & Titipan Produk + Nilai Total Rupiah Keseluruhan Pabrik (Pie / Donut Chart ala Dashboard SMS):**
   - Tampilkan **Pie/Donut Chart** perbandingan **Stock Aktif** vs **Stock Titipan (BAT)** produk jadi dari data `KORAN` / `orders`.
   - Di tengah/header kartu, tampilkan secara menonjol **Nilai Total Rupiah Keseluruhan Pabrik** (format `Rp ...`, dihitung dari akumulasi nilai stok produk jadi — tambahkan dukungan kolom/estimasi `harga_satuan` jika tersedia di orders/stockyard — dan/atau total valuasi aset stok material strategis MATGIS yang memiliki `harga_satuan * saldo_akhir`, tampilkan breakdown angkanya dengan jelas agar transparan dan tidak Rp 0).

---

## 3. PEMISAHAN & OTOMASI SYNC KE MATERIAL STRATEGIS & STOCKYARD (SMS) — UPDATE CUKUP LEWAT WEBSITE
Perbaiki pemetaan Spreadsheet ID dan jalur sinkronisasi otomatis agar user tidak perlu menyentuh spreadsheet secara manual lagi:

### A. Auto-Sync Material Strategis (`src/lib/server/matgis-sync.ts`)
- **PERBAIKI SPREADSHEET ID MATERIAL STRATEGIS** menjadi ID yang benar:
  - `MATGIS_SPREADSHEET_ID`: **`186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw`** (Target web: `https://material-strategis-wika-pasuruan.vercel.app/`).
- Setiap kali user menyimpan / mengedit / menghapus transaksi pada **Pendatangan Material** (`/penerimaan/material/pendatangan`) atau **Pemakaian / Hari** (`/penerimaan/material/pemakaian`):
  1. Simpan ke Supabase (`inventory_items` & `inventory_transactions`).
  2. Otomatis update baris material terkait di Google Spreadsheet **`186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw`** (cocokkan via `KSD` atau `Nama Material`: perbarui `PENDATANGAN`, `PEMAKAIAN PER HARI`, `SALDO AKHIR`, `Rupiah`, `HarSat`, dan append log ke sheet `database` jika ada) sehingga website `material-strategis-wika-pasuruan.vercel.app` langsung ter-update otomatis tanpa user perlu membuka spreadsheet.

### B. Auto-Sync Stockyard Management System / SMS (`src/lib/server/stockyard-sync.ts`)
- Buat modul sinkronisasi khusus Stockyard menggunakan target resmi dari tim operasional:
  - `STOCKYARD_SPREADSHEET_ID`: **`18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8`** (Spreadsheet Opname Pasuruan)
  - `STOCKYARD_APPS_SCRIPT_URL`: **`https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec`** (Dashboard Stockyard / SMS)
- Hubungkan secara otomatis (non-blocking agar tidak menghambat UI) pada alur stok produk jadi:
  1. **Saat input/edit/hapus Produksi P2 dan BA (`/produksi`)**: otomatis **menambah** `Realisasi Produksi` & `Stock Aktif` di database/KORAN $\rightarrow$ otomatis push update stok produk terkait ke Spreadsheet Opname Pasuruan (`18CQf98j5...`) dan trigger webhook `STOCKYARD_APPS_SCRIPT_URL`.
  2. **Saat input/edit/hapus Distribusi & Rit (`/distribusi`)**: otomatis **mengurangi** `Stock Aktif` / `Stock Titipan` di database/KORAN $\rightarrow$ otomatis push update stok produk terkait ke Spreadsheet Opname Pasuruan (`18CQf98j5...`) dan trigger webhook `STOCKYARD_APPS_SCRIPT_URL`.
  3. **Saat edit langsung di KORAN (`/koran`)**: otomatis push pembaruan stok ke Stockyard (`18CQf98j5...` + webhook Apps Script).
- Pertahankan juga sinkronisasi 6 sheet master monitoring (`11kq7YKpFdcFNku99Wi26TUp2W13ISPI474IRhzfEhm8`) agar tetap berjalan mulus.
- Di halaman `/integrasi`, tampilkan status & tombol **Sync Manual** terpisah untuk ketiga target (1. Master Monitoring 6 Sheet, 2. Material Strategis, 3. Stockyard / SMS) agar mudah dipantau dan diuji.

---

## 4. FITUR SEARCH BERDASARKAN NPP + RINGKASAN PROGRES DI `/produksi` & `/distribusi`
Tambahkan fitur pencarian berdasarkan **No. NPP** pada KEDUA halaman: **Produksi P2 dan BA (`/produksi`)** dan **Distribusi & Rit (`/distribusi`)**:
1. **Posisi UI:** Letakkan input pencarian **`Cari No. NPP...`** (dengan ikon `Search` dan tombol clear `X`) tepat **di sebelah bar Dropdown Minggu WIKA** agar langsung mudah dijangkau.
2. **Perilaku Filter & Kartu Ringkasan Progres NPP (NPP Summary Banner):**
   - Ketika user mengetikkan atau memilih sebagian/seluruh `No. NPP` (misal `26.1E.0170` atau `26.1E.0852`):
     - Saring tabel arsip/riwayat di bawah agar menampilkan entri yang cocok dengan NPP tersebut (bisa mencari lintas minggu saat kolom NPP diisi agar user tidak bingung jika NPP tersebut diproduksi di minggu lain!).
     - Munculkan **Panel Ringkasan Progres NPP** yang rapi tepat di bawah bar pencarian, menampilkan agregasi real-time dari `DataProvider` untuk NPP yang dicari:
       - **Info NPP:** `No. NPP`, `Pelanggan`, `Nama Proyek`, `Jumlah Item Produk`
       - **Target SPPrB:** Total Qty SPPrB (batang)
       - **Sudah Produksi:** Total Realisasi Produksi (batang + `%` dari target)
       - **Sudah Distribusi:** Total Realisasi Distribusi (batang + `%` dari produksi/target)
       - **Sisa Produksi (Backlog)** & **Stok Saat Ini di Yard** (`Stock Aktif` + `Stock Titipan`)
     - Jika dalam 1 NPP terdapat beberapa `Type Produk`, sediakan tabel kecil expandable di dalam panel tersebut agar user bisa melihat rincian produksi & distribusi per tipe produk untuk NPP tersebut.

---

## 5. VALIDATION
- Jalankan `npm run build` dan pastikan **0 TypeScript errors dan 0 build/prerender errors**.
- Verifikasi keempat grafik di `/` menampilkan data nyata (bukan `0` atau kosong).
- Verifikasi PDF Form P-2 ter-download rapi dalam 1 halaman A4 Landscape tanpa ada teks/kolom yang terpotong.
- Verifikasi pencarian NPP di `/produksi` dan `/distribusi` langsung memunculkan ringkasan sudah produksi & distribusi berapa.