-- =============================================================================
-- PT WIJAYA KARYA BETON Tbk — PPB PASURUAN (PLANT 2F)
-- Integrated Production & Distribution Command Center — PostgreSQL Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Master Pesanan (SPPrB)
CREATE TABLE IF NOT EXISTS public.orders (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  no_npp                   TEXT NOT NULL,
  no_spprb                 TEXT NOT NULL DEFAULT '',
  pelanggan                TEXT NOT NULL,
  proyek                   TEXT NOT NULL DEFAULT '',
  wilayah_penjualan        TEXT,
  kode_klasifikasi         TEXT NOT NULL CHECK (kode_klasifikasi IN ('PO', 'PI', 'RT', 'HD', 'BR', 'RY', 'MR', 'OT')),
  kategori_sheet           TEXT NOT NULL CHECK (kategori_sheet IN ('TL', 'TP_BULAT', 'TP_KOTAK', 'PRACETAK')),
  tanggal_penerimaan_spprb DATE,
  jalur_default            TEXT,
  harga_satuan             NUMERIC(16, 2) DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_no_npp ON public.orders (no_npp);
CREATE INDEX IF NOT EXISTS idx_orders_no_spprb ON public.orders (no_spprb);
CREATE INDEX IF NOT EXISTS idx_orders_kategori ON public.orders (kategori_sheet);

-- 2. Item Produk per Pesanan
CREATE TABLE IF NOT EXISTS public.order_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  kode_sumber_daya    TEXT NOT NULL DEFAULT '-',
  type_produk         TEXT NOT NULL,
  qty_spprb           INTEGER NOT NULL DEFAULT 0 CHECK (qty_spprb >= 0),
  prod_sd_minggu_lalu INTEGER NOT NULL DEFAULT 0,
  dist_sd_minggu_lalu INTEGER NOT NULL DEFAULT 0,
  volume_m3_per_unit  NUMERIC(12, 4),
  harga_satuan        NUMERIC(16, 2),
  lokasi              TEXT,
  keterangan          TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);

-- 3. Log Produksi Harian (Digital Form P-2)
CREATE TABLE IF NOT EXISTS public.production_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal         DATE NOT NULL,
  minggu_ke       INTEGER NOT NULL,
  tahun           INTEGER NOT NULL,
  jalur           TEXT NOT NULL,
  shift           TEXT NOT NULL CHECK (shift IN ('P', 'S', 'M')),
  order_item_id   UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  ra_rencana      INTEGER NOT NULL DEFAULT 0 CHECK (ra_rencana >= 0),
  ri_realisasi    INTEGER NOT NULL DEFAULT 0 CHECK (ri_realisasi >= 0),
  selisih         INTEGER GENERATED ALWAYS AS (ri_realisasi - ra_rencana) STORED,
  tenaga_kerja_p  INTEGER,
  tenaga_kerja_s  INTEGER,
  tenaga_kerja_m  INTEGER,
  keterangan      TEXT,
  status_approval TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status_approval IN ('DRAFT', 'DIPERIKSA', 'DISETUJUI')),
  nama_kkr        TEXT NOT NULL DEFAULT '',
  nama_pemeriksa  TEXT,
  nama_mengetahui TEXT,
  diperiksa_at    TIMESTAMPTZ,
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_production_logs_tanggal ON public.production_logs (tanggal);
CREATE INDEX IF NOT EXISTS idx_production_logs_item ON public.production_logs (order_item_id);

-- 4. Log Distribusi & Ritase Harian
CREATE TABLE IF NOT EXISTS public.distribution_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tanggal         DATE NOT NULL,
  minggu_ke       INTEGER NOT NULL,
  tahun           INTEGER NOT NULL,
  order_item_id   UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  jenis_stok      TEXT NOT NULL CHECK (jenis_stok IN ('AKTIF', 'TITIPAN')),
  nomor_rit       INTEGER NOT NULL CHECK (nomor_rit BETWEEN 1 AND 30),
  qty_batang      INTEGER NOT NULL CHECK (qty_batang > 0),
  nomor_bat       TEXT,
  no_polisi_truk  TEXT,
  keterangan      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_distribution_logs_tanggal ON public.distribution_logs (tanggal);
CREATE INDEX IF NOT EXISTS idx_distribution_logs_item ON public.distribution_logs (order_item_id);

-- 5. Stock Titipan (BAT Registry)
CREATE TABLE IF NOT EXISTS public.stock_titipan (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  nomor_bat     TEXT NOT NULL,
  tanggal_bat   DATE NOT NULL,
  qty_awal      INTEGER NOT NULL CHECK (qty_awal >= 0),
  volume_m3     NUMERIC(12, 3),
  nilai_rp      NUMERIC(18, 2),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_titipan_item ON public.stock_titipan (order_item_id);

-- 6. Audit Log Sinkronisasi & Export
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target         TEXT NOT NULL CHECK (target IN ('GOOGLE_SHEETS', 'EXCEL_EXPORT')),
  status         TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'DRY_RUN')),
  sheets_updated TEXT[] NOT NULL DEFAULT '{}',
  rows_synced    INTEGER NOT NULL DEFAULT 0,
  message        TEXT NOT NULL DEFAULT '',
  synced_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_synced_at ON public.sync_logs (synced_at DESC);

-- 7. Pengaturan Integrasi (single-row config)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id             INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_sync      BOOLEAN NOT NULL DEFAULT TRUE,
  spreadsheet_id TEXT NOT NULL DEFAULT ''
);

INSERT INTO public.app_settings (id, auto_sync, spreadsheet_id)
VALUES (1, TRUE, '')
ON CONFLICT (id) DO NOTHING;

-- Enable Supabase Realtime for live multi-user factory sync
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.orders,
    public.order_items,
    public.production_logs,
    public.distribution_logs,
    public.stock_titipan,
    public.sync_logs;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- =============================================================================
-- Migration v2: Pendatangan & Penerimaan (Material, Suku Cadang, BBM) & Audit Logs
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kategori     TEXT NOT NULL CHECK (kategori IN ('MATERIAL', 'SUKU_CADANG', 'BBM')),
  kode_sd      TEXT NOT NULL DEFAULT '-',
  nama_item    TEXT NOT NULL,
  satuan       TEXT NOT NULL DEFAULT 'Kg',
  stok_awal    NUMERIC(16, 3) NOT NULL DEFAULT 0,
  harga_satuan NUMERIC(18, 2),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_kategori ON public.inventory_items (kategori);
CREATE INDEX IF NOT EXISTS idx_inventory_items_kode_sd ON public.inventory_items (kode_sd);

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id         UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  tanggal         DATE NOT NULL,
  pendatangan     NUMERIC(16, 3) NOT NULL DEFAULT 0,
  pemakaian       NUMERIC(16, 3) NOT NULL DEFAULT 0,
  jalur_pemakaian TEXT,
  keterangan      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_tx_item ON public.inventory_transactions (item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_tx_tanggal ON public.inventory_transactions (tanggal);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  modul      TEXT NOT NULL,
  aksi       TEXT NOT NULL CHECK (aksi IN ('CREATE', 'UPDATE', 'DELETE')),
  ringkasan  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

ALTER TABLE public.inventory_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs DISABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.inventory_items,
    public.inventory_transactions,
    public.audit_logs;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
