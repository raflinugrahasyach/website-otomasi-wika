-- =============================================================================
-- Migration v4 (Revisi 5.1):
-- 1. Tambah `harga_satuan` pada `orders` (dan sudah tersedia pada `order_items`)
-- 2. Tambah `stok_minimal` pada `inventory_items` (default 50 Ton = 50000 Kg)
-- =============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS harga_satuan NUMERIC(16, 2) DEFAULT 0;

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS stok_minimal NUMERIC(16, 2) DEFAULT 50000;

-- Set default stok minimal 50 Ton (50.000 Kg) untuk material satuan Kg, dan 50 untuk satuan lainnya
UPDATE public.inventory_items
SET stok_minimal = CASE
  WHEN UPPER(COALESCE(satuan, '')) = 'KG' THEN 50000
  ELSE 50
END
WHERE stok_minimal IS NULL;
