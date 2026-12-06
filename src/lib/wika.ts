import { addDays, diffDays, dayMonthShort, parseYmd } from "./format";
import type {
  DistributionLog, KategoriSheet, KodeKlasifikasi, Order, OrderItem, ProductionLog, StockTitipan,
} from "./types";

/* ------------------------------------------------------------------ */
/* Product classification (Klasifikasi dan Penjelasan Produk WIKA BETON) */
/* ------------------------------------------------------------------ */
export interface Klasifikasi {
  kode: KodeKlasifikasi;
  nama: string;
  contoh: string;
  sheetDefault: KategoriSheet | null; // null → user chooses (PI)
  sheetOptions: KategoriSheet[];
}
export const KLASIFIKASI: Record<KodeKlasifikasi, Klasifikasi> = {
  PO: { kode: "PO", nama: "PC Poles (Tiang Listrik)", contoh: "023/PO/SPPrB/II/WP-V/2026/P01", sheetDefault: "TL", sheetOptions: ["TL"] },
  PI: { kode: "PI", nama: "PC Piles (Tiang Pancang)", contoh: "103/PI/SPPRB/X/SA-V/2026/P02", sheetDefault: null, sheetOptions: ["TP_BULAT", "TP_KOTAK"] },
  RT: { kode: "RT", nama: "Retaining Wall Concrete Products", contoh: "160/RT/SPPRB/VI/WP-V/2026/P04", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
  HD: { kode: "HD", nama: "Hydro Structure Concrete Products", contoh: "044/HD/SPPRB/II/WP-V/2026/P02", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
  BR: { kode: "BR", nama: "Bridge Concrete Products", contoh: "068/BR/SPPRB/IX/SA-V/2026/P00", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
  RY: { kode: "RY", nama: "Railway Concrete Products", contoh: "160/RY/SPPRB/XI/SA-V/2026/P00", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
  MR: { kode: "MR", nama: "Marine Structure Concrete Products", contoh: "101/MR/SPPRB/SPPRB/XI/SA-IV/2026/P00", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
  OT: { kode: "OT", nama: "Other Concrete Products", contoh: "026/OT/SPPRB/VIII/SA-V/2026/P00", sheetDefault: "PRACETAK", sheetOptions: ["PRACETAK"] },
};

export const KATEGORI_LABEL: Record<KategoriSheet, string> = {
  PRACETAK: "Pracetak",
  TP_KOTAK: "TP Kotak",
  TP_BULAT: "TP Bulat",
  TL: "Tiang Listrik",
};
export const KATEGORI_TAB: Record<KategoriSheet, string> = {
  PRACETAK: "PRACETAK",
  TP_KOTAK: "TP KOTAK",
  TP_BULAT: "TP BULAT",
  TL: "TIANG LISTRIK",
};
export const KATEGORI_ORDER: KategoriSheet[] = ["PRACETAK", "TP_KOTAK", "TP_BULAT", "TL"];

/** Extracts the product code from the middle of a No. SPPrB, e.g. `103/PI/SPPRB/...` → PI */
export function parseKodeFromSpprb(spprb: string): KodeKlasifikasi | null {
  const m = spprb.toUpperCase().match(/\/(PO|PI|RT|HD|BR|RY|MR|OT)\//);
  return m ? (m[1] as KodeKlasifikasi) : null;
}

export function kategoriFromKode(kode: string, type = ""): KategoriSheet {
  if (kode === "PO") return "TL";
  if (kode === "PI") return /^(\d+)\.\1\./.test(type.trim()) ? "TP_KOTAK" : "TP_BULAT";
  return "PRACETAK";
}

export const WILAYAH_OPTIONS = ["WP-5 (Surabaya/Jatim)", "WP-4 (Balikpapan/Kalimantan)", "WP-6 (Sulawesi)"];
export const wilayahShort = (w: string | null) => (w ? w.split(" ")[0] : "–");

/* ------------------------------------------------------------------ */
/* WIKA week cycle: Thursday → Wednesday                               */
/* ------------------------------------------------------------------ */
export const WEEK_ANCHOR = { week: 44, start: "2026-11-19" }; // Minggu 44 = Kam 19 – Rab 25 Nov 2026
export const DAY_LABELS = ["Kam", "Jum", "Sab", "Min", "Sen", "Sel", "Rab"] as const;

export function weekOf(dateYmd: string): { minggu: number; tahun: number; start: string; end: string } {
  const diff = diffDays(dateYmd, WEEK_ANCHOR.start);
  const idx = Math.floor(diff / 7);
  const start = addDays(WEEK_ANCHOR.start, idx * 7);
  return { minggu: WEEK_ANCHOR.week + idx, tahun: parseYmd(start).getUTCFullYear(), start, end: addDays(start, 6) };
}
export function weekStartOf(minggu: number): string {
  return addDays(WEEK_ANCHOR.start, (minggu - WEEK_ANCHOR.week) * 7);
}
export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
export function weekLabel(minggu: number): string {
  const s = weekStartOf(minggu);
  const e = addDays(s, 6);
  const fs = dayMonthShort(s);
  const fe = dayMonthShort(e);
  return `Minggu ${minggu} • ${fs.replace(/^\w+ /, (m) => m)} – ${fe} ${parseYmd(e).getUTCFullYear()}`;
}

/* ------------------------------------------------------------------ */
/* Live monitoring formulas                                            */
/* ------------------------------------------------------------------ */
export interface MonitoringRow {
  item: OrderItem;
  order: Order;
  qty: number;
  prodLL: number;
  prodDays: number[]; // 7 values Kam..Rab
  prodIni: number;
  sisaProd: number; // prodIni - qty (≤ 0 means remaining)
  distLL: number;
  distDays: number[];
  distIni: number;
  sisaDist: number;
  stockAktif: number;
  stockTitipan: number;
  progres: number; // 0..100
  hasActivity: boolean;
}

export interface Totals {
  qty: number; prodIni: number; prodMinggu: number; backlog: number; achievement: number;
  distMinggu: number; totalRit: number; stockAktif: number; stockTitipan: number;
  prodDays: number[]; distDays: number[];
}

export interface Computed {
  rows: MonitoringRow[];
  totals: Totals;
  byKategori: Record<KategoriSheet, Totals & { count: number }>;
  start: string;
  end: string;
  days: string[];
}

const emptyTotals = (): Totals => ({
  qty: 0, prodIni: 0, prodMinggu: 0, backlog: 0, achievement: 0, distMinggu: 0, totalRit: 0, stockAktif: 0, stockTitipan: 0,
  prodDays: Array(7).fill(0), distDays: Array(7).fill(0),
});

export function computeMonitoring(
  orders: Order[], items: OrderItem[], prodLogs: ProductionLog[], distLogs: DistributionLog[], titipan: StockTitipan[], weekStart: string,
): Computed {
  const days = weekDays(weekStart);
  const end = days[6];
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const prodBefore = new Map<string, number>();
  const prodWeek = new Map<string, number[]>();
  const distBefore = new Map<string, number>();
  const distWeek = new Map<string, number[]>();
  const titipDist = new Map<string, number>();
  const ritKeys = new Set<string>();

  for (const l of prodLogs) {
    if (l.tanggal < weekStart) prodBefore.set(l.order_item_id, (prodBefore.get(l.order_item_id) ?? 0) + (l.ri_realisasi || 0));
    else if (l.tanggal <= end) {
      const arr = prodWeek.get(l.order_item_id) ?? Array(7).fill(0);
      arr[diffDays(l.tanggal, weekStart)] += l.ri_realisasi || 0;
      prodWeek.set(l.order_item_id, arr);
    }
  }
  for (const l of distLogs) {
    if (l.tanggal < weekStart) distBefore.set(l.order_item_id, (distBefore.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
    else if (l.tanggal <= end) {
      const arr = distWeek.get(l.order_item_id) ?? Array(7).fill(0);
      arr[diffDays(l.tanggal, weekStart)] += l.qty_batang || 0;
      distWeek.set(l.order_item_id, arr);
    }
    if (l.jenis_stok === "TITIPAN" && l.tanggal <= end) titipDist.set(l.order_item_id, (titipDist.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
  }
  const titipAwal = new Map<string, number>();
  for (const t of titipan) titipAwal.set(t.order_item_id, (titipAwal.get(t.order_item_id) ?? 0) + (t.qty_awal || 0));

  const rows: MonitoringRow[] = [];
  const totals = emptyTotals();
  const byKategori = {
    PRACETAK: { ...emptyTotals(), count: 0 }, TP_KOTAK: { ...emptyTotals(), count: 0 },
    TP_BULAT: { ...emptyTotals(), count: 0 }, TL: { ...emptyTotals(), count: 0 },
  } as Computed["byKategori"];

  for (const it of items) {
    const order = orderMap.get(it.order_id);
    if (!order) continue;
    const prodDays = prodWeek.get(it.id) ?? Array(7).fill(0);
    const distDays = distWeek.get(it.id) ?? Array(7).fill(0);
    const prodLL = (it.prod_sd_minggu_lalu || 0) + (prodBefore.get(it.id) ?? 0);
    const distLL = (it.dist_sd_minggu_lalu || 0) + (distBefore.get(it.id) ?? 0);
    const prodSum = prodDays.reduce((a, b) => a + b, 0);
    const distSum = distDays.reduce((a, b) => a + b, 0);
    const prodIni = prodLL + prodSum; // prod_sd_hari_ini
    const distIni = distLL + distSum; // dist_sd_hari_ini
    const qty = it.qty_spprb || 0;
    const stockTitipan = Math.max(0, (titipAwal.get(it.id) ?? 0) - (titipDist.get(it.id) ?? 0));
    const stockAktif = Math.max(0, prodIni - distIni - stockTitipan);
    const progres = qty > 0 ? Math.min(100, (prodIni / qty) * 100) : 0;
    const hasActivity = qty > 0 || prodIni > 0 || distIni > 0 || stockTitipan > 0;
    if (!hasActivity) continue;
    const row: MonitoringRow = {
      item: it, order, qty, prodLL, prodDays, prodIni, sisaProd: prodIni - qty, distLL, distDays, distIni,
      sisaDist: distIni - qty, stockAktif, stockTitipan, progres, hasActivity,
    };
    rows.push(row);
    for (const tgt of [totals, byKategori[order.kategori_sheet] ?? byKategori.PRACETAK]) {
      tgt.qty += qty;
      tgt.prodIni += prodIni;
      tgt.prodMinggu += prodSum;
      tgt.backlog += Math.max(0, qty - prodIni);
      tgt.achievement += Math.min(prodIni, qty);
      tgt.distMinggu += distSum;
      tgt.stockAktif += stockAktif;
      tgt.stockTitipan += stockTitipan;
      prodDays.forEach((v, i) => (tgt.prodDays[i] += v));
      distDays.forEach((v, i) => (tgt.distDays[i] += v));
    }
    (byKategori[order.kategori_sheet] ?? byKategori.PRACETAK).count++;
  }
  for (const l of distLogs) {
    if (l.tanggal >= weekStart && l.tanggal <= end) {
      const o = items.find((i) => i.id === l.order_item_id)?.order_id ?? "";
      ritKeys.add(`${l.tanggal}|${o}|${l.jenis_stok}|${l.nomor_rit}`);
    }
  }
  totals.totalRit = ritKeys.size;
  return { rows, totals, byKategori, start: weekStart, end, days };
}

/** Status class helper for "Sisa Produksi" cell. */
export function sisaTone(sisa: number, progres: number, qty: number): "done" | "over" | "warn" | "risk" | "none" {
  if (qty <= 0) return "none";
  if (sisa === 0) return "done";
  if (sisa > 0) return "over";
  return progres >= 50 ? "warn" : "risk";
}

export function agingBucket(tanggalBat: string, refDate: string): { label: string; tone: "green" | "amber" | "red"; days: number } {
  const days = Math.max(0, diffDays(refDate, tanggalBat));
  if (days < 30) return { label: "< 30 Hari", tone: "green", days };
  if (days <= 60) return { label: "30–60 Hari", tone: "amber", days };
  return { label: "> 60 Hari", tone: "red", days };
}

export function shortId(s: string) {
  return s.slice(0, 8);
}
