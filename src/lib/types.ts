export type KodeKlasifikasi = "PO" | "PI" | "RT" | "HD" | "BR" | "RY" | "MR" | "OT";
export type KategoriSheet = "TL" | "TP_BULAT" | "TP_KOTAK" | "PRACETAK";
export type Shift = "P" | "S" | "M";
export type StatusApproval = "DRAFT" | "DIPERIKSA" | "DISETUJUI";
export type JenisStok = "AKTIF" | "TITIPAN";

export interface Order {
  id: string;
  no_npp: string;
  no_spprb: string;
  pelanggan: string;
  proyek: string;
  wilayah_penjualan: string | null;
  kode_klasifikasi: KodeKlasifikasi | string;
  kategori_sheet: KategoriSheet;
  tanggal_penerimaan_spprb: string | null;
  jalur_default: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  kode_sumber_daya: string;
  type_produk: string;
  qty_spprb: number;
  prod_sd_minggu_lalu: number;
  dist_sd_minggu_lalu: number;
  volume_m3_per_unit: number | null;
  harga_satuan: number | null;
  lokasi?: string | null;
  keterangan?: string | null;
  created_at: string;
}

export interface ProductionLog {
  id: string;
  tanggal: string;
  minggu_ke: number;
  tahun: number;
  jalur: string;
  shift: Shift;
  order_item_id: string;
  ra_rencana: number;
  ri_realisasi: number;
  selisih: number;
  tenaga_kerja_p: number | null;
  tenaga_kerja_s: number | null;
  tenaga_kerja_m: number | null;
  keterangan: string | null;
  status_approval: StatusApproval;
  nama_kkr: string;
  nama_pemeriksa: string | null;
  nama_mengetahui: string | null;
  approved_at: string | null;
  diperiksa_at?: string | null;
  created_at: string;
}

export interface DistributionLog {
  id: string;
  tanggal: string;
  minggu_ke: number;
  tahun: number;
  order_item_id: string;
  jenis_stok: JenisStok;
  nomor_rit: number;
  qty_batang: number;
  nomor_bat: string | null;
  no_polisi_truk: string | null;
  keterangan: string | null;
  created_at: string;
}

export interface StockTitipan {
  id: string;
  order_item_id: string;
  nomor_bat: string;
  tanggal_bat: string;
  qty_awal: number;
  volume_m3: number | null;
  nilai_rp: number | null;
  created_at: string;
}

export interface SyncLog {
  id: string;
  target: "GOOGLE_SHEETS" | "EXCEL_EXPORT";
  status: "SUCCESS" | "FAILED" | "DRY_RUN";
  sheets_updated: string[];
  rows_synced: number;
  message: string;
  synced_at: string;
}

export interface ProyekBerjalanRow {
  jalur: string;
  pelanggan: string;
  type_produk: string;
  qty_spprb: number;
  prod_sd_hari_ini: number;
  sisa_produksi: number;
  stock_aktif: number;
  progres_pct: number;
}

export interface Settings {
  auto_sync: boolean;
  spreadsheet_id: string;
}

export interface Dataset {
  meta: {
    pabrik: string;
    kode_pabrik: string;
    minggu_ke: number;
    tahun: number;
    week_start: string;
    week_end: string;
    as_of: string;
    generated_at: string;
    sources: string[];
  };
  orders: Order[];
  order_items: OrderItem[];
  production_logs: ProductionLog[];
  distribution_logs: DistributionLog[];
  stock_titipan: StockTitipan[];
  sync_logs: SyncLog[];
  proyek_berjalan: ProyekBerjalanRow[];
}

export interface Snapshot extends Dataset {
  settings: Settings;
  backend: "supabase" | "local";
  sheets: { configured: boolean; spreadsheet_id: string | null };
}

export type Mutation =
  | { op: "createOrder"; order: Omit<Order, "id" | "created_at" | "updated_at">; items: Omit<OrderItem, "id" | "order_id" | "created_at">[] }
  | { op: "deleteOrder"; id: string }
  | { op: "addProductionLogs"; logs: Omit<ProductionLog, "id" | "created_at" | "selisih">[] }
  | { op: "setProductionStatus"; tanggal: string; jalur: string; status: StatusApproval; nama?: string }
  | { op: "deleteProductionLogs"; ids: string[] }
  | { op: "addDistributionLogs"; logs: Omit<DistributionLog, "id" | "created_at">[] }
  | { op: "deleteDistributionLogs"; ids: string[] }
  | { op: "addStockTitipan"; records: Omit<StockTitipan, "id" | "created_at">[] }
  | { op: "mergeDataset"; dataset: Partial<Dataset> }
  | { op: "updateSettings"; settings: Partial<Settings> }
  | { op: "resetDemo" };
