-- =============================================================================
-- Migration v3: Kolom Total Rupiah & Harga Satuan untuk Transaksi MATGIS
-- Jalankan di Supabase SQL Editor agar input Pendatangan Material menyimpan
-- nilai Rupiah & Harga Satuan secara persisten.
-- =============================================================================

ALTER TABLE public.inventory_transactions
  ADD COLUMN IF NOT EXISTS total_rupiah NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS harga_satuan NUMERIC(16, 2);
