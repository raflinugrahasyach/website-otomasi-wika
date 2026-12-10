/**
 * Seed live Supabase PostgreSQL from src/data/wika-pasuruan-seed.json
 *   npx tsx --env-file=.env.local scripts/seed-supabase.ts
 */
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("Error: Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) first.");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const seedPath = path.resolve(__dirname, "..", "src", "data", "wika-pasuruan-seed.json");
const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));

/** Exact column whitelist matching supabase/schema.sql & migration_v2_matgis.sql. */
const ALLOWED_COLUMNS: Record<string, readonly string[]> = {
  orders: [
    "id", "no_npp", "no_spprb", "pelanggan", "proyek", "wilayah_penjualan",
    "kode_klasifikasi", "kategori_sheet", "tanggal_penerimaan_spprb", "jalur_default",
    "created_at", "updated_at",
  ],
  order_items: [
    "id", "order_id", "kode_sumber_daya", "type_produk", "qty_spprb",
    "prod_sd_minggu_lalu", "dist_sd_minggu_lalu", "volume_m3_per_unit",
    "harga_satuan", "lokasi", "keterangan", "created_at",
  ],
  production_logs: [
    "id", "tanggal", "minggu_ke", "tahun", "jalur", "shift", "order_item_id",
    "ra_rencana", "ri_realisasi", "tenaga_kerja_p", "tenaga_kerja_s", "tenaga_kerja_m",
    "keterangan", "status_approval", "nama_kkr", "nama_pemeriksa", "nama_mengetahui",
    "diperiksa_at", "approved_at", "created_at",
  ],
  distribution_logs: [
    "id", "tanggal", "minggu_ke", "tahun", "order_item_id", "jenis_stok",
    "nomor_rit", "qty_batang", "nomor_bat", "no_polisi_truk", "keterangan", "created_at",
  ],
  stock_titipan: [
    "id", "order_item_id", "nomor_bat", "tanggal_bat", "qty_awal",
    "volume_m3", "nilai_rp", "created_at",
  ],
  inventory_items: [
    "id", "kategori", "kode_sd", "nama_item", "satuan", "stok_awal",
    "harga_satuan", "created_at", "updated_at",
  ],
  inventory_transactions: [
    "id", "item_id", "tanggal", "pendatangan", "pemakaian",
    "jalur_pemakaian", "keterangan", "created_at",
  ],
  audit_logs: [
    "id", "modul", "aksi", "ringkasan", "created_at",
  ],
  sync_logs: [
    "id", "target", "status", "sheets_updated", "rows_synced", "message", "synced_at",
  ],
};

function sanitizeRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const cols = ALLOWED_COLUMNS[table];
  if (!cols) return row;
  const out: Record<string, unknown> = {};
  for (const c of cols) {
    if (c in row && row[c] !== undefined) out[c] = row[c];
  }
  return out;
}

async function upsertBatches(table: string, rows: Record<string, unknown>[], optional = false) {
  if (!rows?.length) return;
  const clean = rows.map((r) => sanitizeRow(table, r));
  for (let i = 0; i < clean.length; i += 300) {
    const chunk = clean.slice(i, i + 300);
    const { error } = await sb.from(table).upsert(chunk);
    if (error) {
      if (optional) {
        console.warn(`⚠ Lewati ${table}: ${error.message} (jalankan supabase/migration_v2_matgis.sql terlebih dahulu)`);
        return;
      }
      throw new Error(`${table} batch ${i}: ${error.message}`);
    }
  }
  console.log(`✔ ${table}: ${clean.length} rows`);
}

async function main() {
  await upsertBatches("orders", seed.orders ?? []);
  await upsertBatches("order_items", seed.order_items ?? []);
  await upsertBatches("production_logs", seed.production_logs ?? []);
  await upsertBatches("distribution_logs", seed.distribution_logs ?? []);
  await upsertBatches("stock_titipan", seed.stock_titipan ?? []);
  await upsertBatches("inventory_items", seed.inventory_items ?? [], true);
  await upsertBatches("inventory_transactions", seed.inventory_transactions ?? [], true);
  await upsertBatches("audit_logs", seed.audit_logs ?? [], true);
  await upsertBatches("sync_logs", seed.sync_logs ?? []);
  console.log("Done seeding Supabase.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
