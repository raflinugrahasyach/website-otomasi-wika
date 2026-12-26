import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditLog, Dataset, InventoryItem, InventoryTransaction, Settings } from "../types";
import type { Change, State, TableName } from "../mutations";
import { defaultSettings, seedDataset } from "./local-store";

export const supabaseConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY));

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) as string,
      { auth: { persistSession: false } },
    );
  }
  return client;
}

async function fetchAll<T>(table: string, order = "created_at", optional = false): Promise<T[] | null> {
  const out: T[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await sb().from(table).select("*").order(order, { ascending: true }).range(from, from + page - 1);
    if (error) {
      if (optional) return null;
      throw new Error(`Supabase ${table}: ${error.message}`);
    }
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < page) break;
  }
  return out;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const ALLOWED_COLUMNS: Record<string, readonly string[]> = {
  orders: [
    "id", "no_npp", "no_spprb", "pelanggan", "proyek", "wilayah_penjualan",
    "kode_klasifikasi", "kategori_sheet", "tanggal_penerimaan_spprb", "jalur_default",
    "harga_satuan", "created_at", "updated_at",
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
    "stok_minimal", "harga_satuan", "created_at", "updated_at",
  ],
  inventory_transactions: [
    "id", "item_id", "tanggal", "pendatangan", "pemakaian",
    "total_rupiah", "harga_satuan", "jalur_pemakaian", "keterangan", "created_at",
  ],
  audit_logs: [
    "id", "modul", "aksi", "ringkasan", "created_at",
  ],
  sync_logs: [
    "id", "target", "status", "sheets_updated", "rows_synced", "message", "synced_at",
  ],
  app_settings: ["id", "auto_sync", "spreadsheet_id"],
};

const OPTIONAL_V2_TABLES = new Set(["inventory_items", "inventory_transactions", "audit_logs"]);

function sanitizeRows(table: string, rows: Record<string, unknown>[]): Record<string, unknown>[] {
  const cols = ALLOWED_COLUMNS[table];
  if (!cols) return rows;
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const c of cols) {
      if (c in row && row[c] !== undefined) out[c] = row[c];
    }
    return out;
  });
}

export const supabaseStore = {
  name: "supabase" as const,
  async load(): Promise<State> {
    const [orders, items, prod, dist, titipan, invItemsRaw, invTxRaw, auditRes, sync] = await Promise.all([
      fetchAll<Dataset["orders"][number]>("orders"),
      fetchAll<Dataset["order_items"][number]>("order_items"),
      fetchAll<Dataset["production_logs"][number]>("production_logs"),
      fetchAll<Dataset["distribution_logs"][number]>("distribution_logs"),
      fetchAll<Dataset["stock_titipan"][number]>("stock_titipan"),
      fetchAll<InventoryItem>("inventory_items", "nama_item", true),
      fetchAll<InventoryTransaction>("inventory_transactions", "tanggal", true),
      sb().from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
      sb().from("sync_logs").select("*").order("synced_at", { ascending: false }).limit(200),
    ]);

    const { data: st } = await sb().from("app_settings").select("*").eq("id", 1).maybeSingle();
    const settings: Settings = st ? { auto_sync: Boolean(st.auto_sync), spreadsheet_id: st.spreadsheet_id ?? "" } : defaultSettings();

    // If v2 migration hasn't been run yet, fall back cleanly to seeded MATGIS inventory for viewing
    const seedFallback = invItemsRaw === null ? seedDataset() : null;
    const invItems: InventoryItem[] = (invItemsRaw ?? seedFallback?.inventory_items ?? []).map((i) => ({
      ...i,
      stok_awal: Number(i.stok_awal) || 0,
      harga_satuan: num(i.harga_satuan),
      stok_minimal: num(i.stok_minimal),
    }));
    const invTx: InventoryTransaction[] = (invTxRaw ?? seedFallback?.inventory_transactions ?? []).map((tx) => ({
      ...tx,
      pendatangan: Number(tx.pendatangan) || 0,
      pemakaian: Number(tx.pemakaian) || 0,
    }));
    const auditLogs: AuditLog[] = auditRes.error ? [] : ((auditRes.data ?? []) as AuditLog[]);

    const data: Dataset = {
      meta: { pabrik: "Plant 2F Pasuruan", kode_pabrik: "2F", minggu_ke: 44, tahun: 2026, week_start: "2026-11-19", week_end: "2026-11-25", as_of: "2026-11-24", generated_at: new Date().toISOString(), sources: ["Supabase"] },
      orders: (orders ?? []).map((o) => ({ ...o, harga_satuan: num(o.harga_satuan) })),
      order_items: (items ?? []).map((i) => ({ ...i, volume_m3_per_unit: num(i.volume_m3_per_unit), harga_satuan: num(i.harga_satuan) })),
      production_logs: prod ?? [],
      distribution_logs: dist ?? [],
      stock_titipan: (titipan ?? []).map((t) => ({ ...t, volume_m3: num(t.volume_m3), nilai_rp: num(t.nilai_rp) })),
      inventory_items: invItems,
      inventory_transactions: invTx,
      audit_logs: auditLogs,
      sync_logs: (sync.data ?? []) as Dataset["sync_logs"],
      proyek_berjalan: [],
    };
    return { data, settings };
  },
  async save(_next: State, changes: Change[]): Promise<void> {
    for (const c of changes) {
      const table = c.table === ("settings" as string) ? "app_settings" : c.table;
      if (c.type === "upsert") {
        if (!c.rows.length) continue;
        const clean = sanitizeRows(table, c.rows);
        for (let i = 0; i < clean.length; i += 500) {
          const { error } = await sb().from(table).upsert(clean.slice(i, i + 500));
          if (error) {
            // Do not fail core mutations just because audit_logs table wasn't created yet
            if (table === "audit_logs") continue;
            if (OPTIONAL_V2_TABLES.has(table)) {
              throw new Error(`Tabel '${table}' belum dibuat di Supabase. Jalankan supabase/migration_v2_matgis.sql terlebih dahulu.`);
            }
            throw new Error(`Supabase ${table}: ${error.message}`);
          }
        }
      } else {
        if (!c.ids.length) continue;
        const { error } = await sb().from(table as TableName).delete().in("id", c.ids);
        if (error) {
          if (table === "audit_logs") continue;
          if (OPTIONAL_V2_TABLES.has(table)) {
            throw new Error(`Tabel '${table}' belum dibuat di Supabase. Jalankan supabase/migration_v2_matgis.sql terlebih dahulu.`);
          }
          throw new Error(`Supabase ${table}: ${error.message}`);
        }
      }
    }
  },
};
