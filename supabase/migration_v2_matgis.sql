-- =============================================================================
-- PCP - PSR - PEP • PLANT 2F PASURUAN
-- Migration v2: Pendatangan & Penerimaan (Material, Suku Cadang, BBM) & Audit Logs
-- Run this script once in Supabase SQL Editor.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Master Inventory Items (Material, Suku Cadang, BBM)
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

-- 2. Daily Inventory Transactions (Pendatangan & Pemakaian Harian)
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

-- 3. Web CRUD Audit Trail
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  modul      TEXT NOT NULL,
  aksi       TEXT NOT NULL CHECK (aksi IN ('CREATE', 'UPDATE', 'DELETE')),
  ringkasan  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

-- Disable RLS for MVP consistency (matching existing tables)
ALTER TABLE public.inventory_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs DISABLE ROW LEVEL SECURITY;

-- Enable Realtime for new tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.inventory_items,
    public.inventory_transactions,
    public.audit_logs;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
