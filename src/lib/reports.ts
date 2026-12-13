/**
 * Report tables shared by the Excel export and the Google Sheets sync.
 * Cells: primitive values, or `{ f, v }` = live formula (without "=") + cached result.
 */
import { addDays, dayName, diffDays, fmtDateLong, fmtDateNumeric, monthName, parseYmd, safeDiv } from "./format";
import {
  DAY_LABELS, KATEGORI_LABEL, KATEGORI_ORDER, agingBucket, computeMonitoring, weekDays, weekOf,
  type MonitoringRow,
} from "./wika";
import type { DistributionLog, InventoryKategori, KategoriSheet, Order, OrderItem, ProductionLog, StockTitipan, Dataset } from "./types";

export type Cell = string | number | null | { f: string; v: number };
export interface Merge { r1: number; c1: number; r2: number; c2: number }
export interface Table {
  name: string;
  rows: Cell[][];
  merges: Merge[];
  headerRows: number[]; // 1-based row numbers that are table headers (styled)
  totalRows: number[];
  widths: number[];
  freeze?: { row: number; col: number };
  titleRows?: number[];
  kind: "monitoring" | "distribusi" | "titipan" | "proyek" | "produksi" | "distribusi_log" | "inventory";
}

export const colLetter = (n: number): string => {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const SHEET_NAME: Record<KategoriSheet, string> = { PRACETAK: "PRACETAK", TP_KOTAK: "TP KOTAK", TP_BULAT: "TP.BULAT", TL: "TL.2026" };
const PRODUK_LABEL: Record<KategoriSheet, string> = { PRACETAK: "NON PUTAR", TP_KOTAK: "TIANG PANCANG KOTAK", TP_BULAT: "TIANG PANCANG BULAT", TL: "TIANG LISTRIK" };

type Data = Pick<Dataset, "orders" | "order_items" | "production_logs" | "distribution_logs" | "stock_titipan">;

/* ---------------- Master monitoring (one table per category) ---------------- */
export function buildMonitoringTables(data: Data, weekStart: string): Table[] {
  const comp = computeMonitoring(data.orders, data.order_items, data.production_logs, data.distribution_logs, data.stock_titipan, weekStart);
  const w = weekOf(weekStart);
  const days = comp.days;
  const tables: Table[] = [];
  for (const kat of KATEGORI_ORDER) {
    const rows = comp.rows
      .filter((r) => r.order.kategori_sheet === kat)
      .sort((a, b) => a.order.no_npp.localeCompare(b.order.no_npp) || a.item.type_produk.localeCompare(b.item.type_produk));
    const out: Cell[][] = [];
    const merges: Merge[] = [];
    const N = 33;
    const blank = () => Array<Cell>(N).fill(null);
    const line = (c: number, text: string) => { const r = blank(); r[c - 1] = text; return r; };
    out.push(line(1, "PCP - PSR - PEP — PLANT 2F PASURUAN"));
    out.push(line(1, "MONITORING REALISASI, SISA PRODUKSI, DISTRIBUSI DAN STOCK"));
    out.push(line(1, `PRODUK : ${PRODUK_LABEL[kat]}   |   MINGGU : ${w.minggu} / ${w.tahun}   |   ${fmtDateLong(days[6])} (s/d hari ini)`));
    out.push(blank());
    // group header (row 5) + sub header (row 6) + date row (row 7)
    const g = blank();
    g[0] = "NO"; g[1] = "PESANAN SESUAI SPPrB"; g[6] = "PRODUK"; g[8] = "QTY SPPrB"; g[9] = "TGL TERIMA SPPrB";
    g[10] = "REALISASI PRODUKSI"; g[19] = "SISA PRODUKSI"; g[20] = "REALISASI DISTRIBUSI"; g[29] = "SISA DISTRIBUSI";
    g[30] = "STOCK AKTIF"; g[31] = "STOCK TITIPAN"; g[32] = "PROGRES (%)";
    out.push(g);
    const h = blank();
    h[1] = "No. NPP"; h[2] = "Pelanggan"; h[3] = "No. SPPrB"; h[4] = "Proyek"; h[5] = "Klas.";
    h[6] = "Kode Sumber Daya"; h[7] = "Type Produk";
    h[10] = "s/d Hr Lalu"; DAY_LABELS.forEach((d, i) => (h[11 + i] = d)); h[18] = "s/d Hr Ini";
    h[20] = "s/d Hr Lalu"; DAY_LABELS.forEach((d, i) => (h[21 + i] = d)); h[28] = "s/d Hr Ini";
    out.push(h);
    const d = blank();
    days.forEach((x, i) => { d[11 + i] = parseYmd(x).getUTCDate(); d[21 + i] = parseYmd(x).getUTCDate(); });
    out.push(d);
    const first = out.length + 1; // first data row (1-based)
    rows.forEach((r, i) => {
      const n = out.length + 1;
      const L = colLetter;
      const row = blank();
      row[0] = i + 1; row[1] = r.order.no_npp; row[2] = r.order.pelanggan; row[3] = r.order.no_spprb; row[4] = r.order.proyek;
      row[5] = r.order.kode_klasifikasi; row[6] = r.item.kode_sumber_daya; row[7] = r.item.type_produk; row[8] = r.qty;
      row[9] = r.order.tanggal_penerimaan_spprb;
      row[10] = r.prodLL;
      r.prodDays.forEach((v, k) => (row[11 + k] = v));
      row[18] = { f: `${L(11)}${n}+SUM(${L(12)}${n}:${L(18)}${n})`, v: r.prodIni };
      row[19] = { f: `${L(19)}${n}-${L(9)}${n}`, v: r.sisaProd };
      row[20] = r.distLL;
      r.distDays.forEach((v, k) => (row[21 + k] = v));
      row[28] = { f: `${L(21)}${n}+SUM(${L(22)}${n}:${L(28)}${n})`, v: r.distIni };
      row[29] = { f: `${L(29)}${n}-${L(9)}${n}`, v: r.sisaDist };
      row[30] = { f: `MAX(0,${L(19)}${n}-${L(29)}${n}-${L(32)}${n})`, v: r.stockAktif };
      row[31] = r.stockTitipan;
      // AG = progres; guard against #DIV/0!
      row[32] = { f: `IF(${L(9)}${n}>0,MIN(1,${L(19)}${n}/${L(9)}${n}),0)`, v: safeDiv(r.prodIni, r.qty) > 1 ? 1 : safeDiv(r.prodIni, r.qty) };
      out.push(row);
    });
    const last = out.length;
    const tr = blank();
    tr[1] = `TOTAL ${KATEGORI_LABEL[kat].toUpperCase()}`;
    const sumCols = [9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
    const val = (c: number): number => {
      let s = 0;
      rows.forEach((r) => {
        const map: Record<number, number> = { 9: r.qty, 11: r.prodLL, 19: r.prodIni, 20: r.sisaProd, 21: r.distLL, 29: r.distIni, 30: r.sisaDist, 31: r.stockAktif, 32: r.stockTitipan };
        if (c in map) s += map[c];
        else if (c >= 12 && c <= 18) s += r.prodDays[c - 12];
        else if (c >= 22 && c <= 28) s += r.distDays[c - 22];
      });
      return s;
    };
    sumCols.forEach((c) => {
      tr[c - 1] = rows.length ? { f: `SUM(${colLetter(c)}${first}:${colLetter(c)}${last})`, v: val(c) } : 0;
    });
    const totQty = val(9), totProd = val(19);
    const L = colLetter; const tn = out.length + 1;
    tr[32] = { f: `IF(${L(9)}${tn}>0,MIN(1,${L(19)}${tn}/${L(9)}${tn}),0)`, v: Math.min(1, safeDiv(totProd, totQty)) };
    out.push(tr);

    merges.push(
      { r1: 5, c1: 2, r2: 5, c2: 5 }, { r1: 5, c1: 11, r2: 5, c2: 19 }, { r1: 5, c1: 21, r2: 5, c2: 29 },
      { r1: 5, c1: 1, r2: 7, c2: 1 }, { r1: 5, c1: 7, r2: 5, c2: 8 }, { r1: 5, c1: 9, r2: 7, c2: 9 }, { r1: 5, c1: 10, r2: 7, c2: 10 },
      { r1: 5, c1: 20, r2: 7, c2: 20 }, { r1: 5, c1: 30, r2: 7, c2: 30 }, { r1: 5, c1: 31, r2: 7, c2: 31 }, { r1: 5, c1: 32, r2: 7, c2: 32 }, { r1: 5, c1: 33, r2: 7, c2: 33 },
      { r1: 6, c1: 11, r2: 6, c2: 11 },
    );
    tables.push({
      name: SHEET_NAME[kat], rows: out, merges: merges.filter((m) => !(m.r1 === m.r2 && m.c1 === m.c2)), headerRows: [5, 6, 7], totalRows: [out.length],
      widths: [5, 18, 30, 28, 40, 7, 16, 28, 10, 12, 10, 6, 6, 6, 6, 6, 6, 6, 10, 11, 10, 6, 6, 6, 6, 6, 6, 6, 10, 11, 10, 10, 10],
      freeze: { row: 7, col: 8 }, titleRows: [1, 2, 3], kind: "monitoring",
    });
  }
  return tables;
}

/* ---------------- Stock titipan (BAT registry) ---------------- */
export function titipanRows(data: Data, refDate: string) {
  const itemMap = new Map(data.order_items.map((i) => [i.id, i]));
  const orderMap = new Map(data.orders.map((o) => [o.id, o]));
  const sentByItem = new Map<string, number>();
  data.distribution_logs.forEach((l) => {
    if (l.jenis_stok === "TITIPAN" && l.tanggal <= refDate) sentByItem.set(l.order_item_id, (sentByItem.get(l.order_item_id) ?? 0) + l.qty_batang);
  });
  const awalByItem = new Map<string, number>();
  data.stock_titipan.forEach((t) => awalByItem.set(t.order_item_id, (awalByItem.get(t.order_item_id) ?? 0) + t.qty_awal));
  return data.stock_titipan.map((t) => {
    const item = itemMap.get(t.order_item_id);
    const order = item ? orderMap.get(item.order_id) : undefined;
    // distribute the item's titipan shipments over its BAT records proportionally (FIFO by tanggal)
    const sentItem = sentByItem.get(t.order_item_id) ?? 0;
    const siblings = data.stock_titipan.filter((x) => x.order_item_id === t.order_item_id).sort((a, b) => a.tanggal_bat.localeCompare(b.tanggal_bat));
    let remaining = sentItem;
    let terdistribusi = 0;
    for (const s of siblings) {
      const take = Math.min(s.qty_awal, remaining);
      if (s.id === t.id) terdistribusi = take;
      remaining -= take;
    }
    const sisa = Math.max(0, t.qty_awal - terdistribusi);
    const aging = agingBucket(t.tanggal_bat, refDate);
    return { rec: t, item, order, terdistribusi, sisa, aging, nilai: t.nilai_rp ?? (item?.harga_satuan ? item.harga_satuan * sisa : null), volume: t.volume_m3 ?? (item?.volume_m3_per_unit ? item.volume_m3_per_unit * t.qty_awal : null), awalTotal: awalByItem.get(t.order_item_id) ?? 0 };
  });
}

export function buildTitipanTable(data: Data, refDate: string): Table {
  const rows = titipanRows(data, refDate).sort((a, b) => b.aging.days - a.aging.days);
  const out: Cell[][] = [];
  const N = 15;
  const blank = () => Array<Cell>(N).fill(null);
  const t1 = blank(); t1[0] = "PCP - PSR - PEP — PLANT 2F PASURUAN"; out.push(t1);
  const t2 = blank(); t2[0] = "LAPORAN POSISI PERSEDIAAN BARANG JADI (STOCK TITIPAN)"; out.push(t2);
  const t3 = blank(); t3[0] = `Posisi per ${fmtDateLong(refDate)}`; out.push(t3);
  out.push(blank());
  const h = blank();
  ["NO", "Nomor BAT", "No. NPP", "Pelanggan", "No. SPPrB", "Proyek", "Type Produk", "Tgl BAT", "Qty Awal", "Terdistribusi", "Sisa Titipan", "Volume m3", "Nilai Rp", "Umur (Hari)", "Aging"].forEach((x, i) => (h[i] = x));
  out.push(h);
  const first = out.length + 1;
  rows.forEach((r, i) => {
    const n = out.length + 1;
    const row = blank();
    row[0] = i + 1; row[1] = r.rec.nomor_bat; row[2] = r.order?.no_npp ?? ""; row[3] = r.order?.pelanggan ?? ""; row[4] = r.order?.no_spprb ?? "";
    row[5] = r.order?.proyek ?? ""; row[6] = r.item?.type_produk ?? ""; row[7] = r.rec.tanggal_bat; row[8] = r.rec.qty_awal; row[9] = r.terdistribusi;
    row[10] = { f: `I${n}-J${n}`, v: r.sisa };
    row[11] = r.volume !== null ? Math.round(r.volume * 100) / 100 : null; row[12] = r.nilai;
    row[13] = r.aging.days; row[14] = r.aging.label;
    out.push(row);
  });
  const last = out.length;
  const tr = blank(); tr[1] = "TOTAL";
  const sumv = (fn: (x: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + fn(r), 0);
  tr[8] = { f: `SUM(I${first}:I${last})`, v: sumv((r) => r.rec.qty_awal) };
  tr[9] = { f: `SUM(J${first}:J${last})`, v: sumv((r) => r.terdistribusi) };
  tr[10] = { f: `SUM(K${first}:K${last})`, v: sumv((r) => r.sisa) };
  tr[11] = { f: `SUM(L${first}:L${last})`, v: Math.round(sumv((r) => r.volume ?? 0) * 100) / 100 };
  tr[12] = { f: `SUM(M${first}:M${last})`, v: sumv((r) => r.nilai ?? 0) };
  out.push(tr);
  return {
    name: "LAPORAN STOCK TITIPAN", rows: out, merges: [], headerRows: [5], totalRows: [out.length], titleRows: [1, 2, 3],
    widths: [5, 22, 18, 30, 28, 40, 28, 12, 10, 12, 12, 11, 16, 11, 14], freeze: { row: 5, col: 2 }, kind: "titipan",
  };
}

/* ---------------- Proyek berjalan ---------------- */
export function buildProyekTable(data: Data, weekStart: string): Table {
  const comp = computeMonitoring(data.orders, data.order_items, data.production_logs, data.distribution_logs, data.stock_titipan, weekStart);
  const rows = comp.rows.filter((r) => r.qty > 0 && r.prodIni < r.qty).sort((a, b) => (a.order.jalur_default ?? "").localeCompare(b.order.jalur_default ?? "") || a.order.pelanggan.localeCompare(b.order.pelanggan));
  const out: Cell[][] = [];
  const N = 9;
  const blank = () => Array<Cell>(N).fill(null);
  const t1 = blank(); t1[0] = `PROYEK YANG SEDANG BERJALAN — PLANT 2F PASURUAN — Minggu ${weekOf(weekStart).minggu} / ${weekOf(weekStart).tahun}`; out.push(t1);
  out.push(blank());
  const h = blank();
  ["JALUR", "PELANGGAN", "TYPE", "SPPrB", "Prod s/d Hr Ini", "Sisa Prod", "Stock Aktif", "Progres (%)", "No. SPPrB"].forEach((x, i) => (h[i] = x));
  out.push(h);
  const first = out.length + 1;
  rows.forEach((r) => {
    const n = out.length + 1;
    const row = blank();
    row[0] = r.order.jalur_default ?? ""; row[1] = r.order.pelanggan; row[2] = r.item.type_produk; row[3] = r.qty; row[4] = r.prodIni;
    row[5] = { f: `E${n}-D${n}`, v: r.sisaProd }; row[6] = r.stockAktif;
    row[7] = { f: `IF(D${n}>0,MIN(1,E${n}/D${n}),0)`, v: Math.min(1, safeDiv(r.prodIni, r.qty)) };
    row[8] = r.order.no_spprb;
    out.push(row);
  });
  const last = out.length;
  const tr = blank(); tr[2] = "TOTAL";
  const s = (fn: (r: MonitoringRow) => number) => rows.reduce((a, r) => a + fn(r), 0);
  const n = out.length + 1;
  tr[3] = { f: `SUM(D${first}:D${last})`, v: s((r) => r.qty) };
  tr[4] = { f: `SUM(E${first}:E${last})`, v: s((r) => r.prodIni) };
  tr[5] = { f: `E${n}-D${n}`, v: s((r) => r.prodIni) - s((r) => r.qty) };
  tr[6] = { f: `SUM(G${first}:G${last})`, v: s((r) => r.stockAktif) };
  tr[7] = { f: `IF(D${n}>0,MIN(1,E${n}/D${n}),0)`, v: Math.min(1, safeDiv(s((r) => r.prodIni), s((r) => r.qty))) };
  out.push(tr);
  return { name: "PROYEK BERJALAN", rows: out, merges: [], headerRows: [3], totalRows: [out.length], titleRows: [1], widths: [12, 34, 30, 10, 14, 11, 12, 12, 32], freeze: { row: 3, col: 0 }, kind: "proyek" };
}

/* ---------------- Rekap distribusi harian (matrix, one sheet per day) ---------------- */
export const MAX_RIT = 21;
export function distributionMatrix(data: Data, tanggal: string) {
  const itemMap = new Map(data.order_items.map((i) => [i.id, i]));
  const orderMap = new Map(data.orders.map((o) => [o.id, o]));
  const logs = data.distribution_logs.filter((l) => l.tanggal === tanggal);
  type Line = { item: OrderItem; order: Order; rits: Map<number, { qty: number; stok: string }[]>; };
  const byOrder = new Map<string, Map<string, Line>>();
  for (const l of logs) {
    const item = itemMap.get(l.order_item_id);
    if (!item) continue;
    const order = orderMap.get(item.order_id);
    if (!order) continue;
    const g = byOrder.get(order.id) ?? new Map<string, Line>();
    const line = g.get(item.id) ?? { item, order, rits: new Map() };
    const arr = line.rits.get(l.nomor_rit) ?? [];
    arr.push({ qty: l.qty_batang, stok: l.jenis_stok });
    line.rits.set(l.nomor_rit, arr);
    g.set(item.id, line);
    byOrder.set(order.id, g);
  }
  const groups = [...byOrder.entries()].map(([oid, g]) => ({ order: orderMap.get(oid)!, lines: [...g.values()] }))
    .sort((a, b) => (a.order.kategori_sheet === "TL" ? 1 : 0) - (b.order.kategori_sheet === "TL" ? 1 : 0) || a.order.no_npp.localeCompare(b.order.no_npp));
  const ritSet = new Set<string>();
  logs.forEach((l) => { const it = itemMap.get(l.order_item_id); if (it) ritSet.add(`${it.order_id}|${l.jenis_stok}|${l.nomor_rit}`); });
  const totalBatang = logs.reduce((a, l) => a + l.qty_batang, 0);
  return { groups, totalRit: ritSet.size, totalBatang };
}

export function buildDistribusiTables(data: Data, weekStart: string): Table[] {
  const w = weekOf(weekStart);
  const itemMap = new Map(data.order_items.map((i) => [i.id, i]));
  const orderMap = new Map(data.orders.map((o) => [o.id, o]));

  return weekDays(weekStart).map((tgl) => {
    const dayLogs = data.distribution_logs.filter((l) => l.tanggal === tgl);
    // Group by order_item_id + jenis_stok + nomor_bat so each matrix row is distinct & accurate
    interface RowAgg {
      order: Order;
      item: OrderItem;
      stok: string;
      bat: string;
      ket: string;
      rits: Map<number, number>;
    }
    const rowMap = new Map<string, RowAgg>();
    for (const l of dayLogs) {
      const item = itemMap.get(l.order_item_id);
      if (!item) continue;
      const order = orderMap.get(item.order_id);
      if (!order) continue;
      const key = `${item.id}|${l.jenis_stok}|${l.nomor_bat ?? ""}`;
      const cur = rowMap.get(key) ?? {
        order,
        item,
        stok: l.jenis_stok === "TITIPAN" ? "TITIPAN" : "AKTIF",
        bat: l.nomor_bat ?? "-",
        ket: l.keterangan ?? "",
        rits: new Map<number, number>(),
      };
      cur.rits.set(l.nomor_rit, (cur.rits.get(l.nomor_rit) ?? 0) + l.qty_batang);
      if (l.keterangan && !cur.ket) cur.ket = l.keterangan;
      rowMap.set(key, cur);
    }

    const aggRows = Array.from(rowMap.values()).sort(
      (a, b) => a.order.no_npp.localeCompare(b.order.no_npp) || a.item.type_produk.localeCompare(b.item.type_produk),
    );

    const N = 34; // A..AH (10 info cols + 21 rit cols + Jumlah Rit + Total Distribusi + Keterangan)
    const out: Cell[][] = [];
    const merges: Merge[] = [];
    const blank = () => Array<Cell>(N).fill(null);

    // Top Banner Rows (Rows 1–3)
    const r1 = blank(); r1[0] = "PT. WIJAYA KARYA BETON Tbk — PRECAST CONCRETE PLANT PASURUAN (PPB PASURUAN • PLANT 2F)"; out.push(r1);
    const r2 = blank(); r2[0] = "REKAPITULASI DISTRIBUSI HARIAN"; out.push(r2);
    const r3 = blank(); r3[0] = `MINGGU : ${w.minggu} / ${w.tahun}  |  HARI / TANGGAL : ${fmtDateLong(tgl)}`; out.push(r3);
    out.push(blank()); // Row 4 spacer

    // Grouped Table Headers (Rows 5–6)
    const g = blank();
    g[0] = "NO";
    g[1] = "PESANAN SESUAI SPPrB";
    g[5] = "PRODUK";
    g[8] = "JENIS STOK";
    g[10] = "REALISASI DISTRIBUSI PER RITASE (BATANG)";
    g[31] = "JUMLAH RIT";
    g[32] = "TOTAL DISTRIBUSI (BTG)";
    g[33] = "KETERANGAN";
    out.push(g);

    const h = blank();
    h[1] = "No. NPP";
    h[2] = "Pelanggan";
    h[3] = "No. SPPrB";
    h[4] = "Proyek";
    h[5] = "Klas.";
    h[6] = "Kode Sumber Daya";
    h[7] = "Type Produk";
    h[8] = "AKTIF / TITIPAN";
    h[9] = "No. BAT";
    for (let i = 1; i <= MAX_RIT; i++) h[9 + i] = `RIT ${i}`;
    out.push(h);

    merges.push(
      { r1: 5, c1: 1, r2: 6, c2: 1 },   // NO
      { r1: 5, c1: 2, r2: 5, c2: 5 },   // PESANAN SESUAI SPPrB
      { r1: 5, c1: 6, r2: 5, c2: 8 },   // PRODUK
      { r1: 5, c1: 9, r2: 5, c2: 10 },  // JENIS STOK
      { r1: 5, c1: 11, r2: 5, c2: 31 }, // REALISASI DISTRIBUSI PER RITASE
      { r1: 5, c1: 32, r2: 6, c2: 32 }, // JUMLAH RIT
      { r1: 5, c1: 33, r2: 6, c2: 33 }, // TOTAL DISTRIBUSI (BTG)
      { r1: 5, c1: 34, r2: 6, c2: 34 }, // KETERANGAN
    );

    const first = out.length + 1; // Row 7
    const ritStartCol = colLetter(11); // K
    const ritEndCol = colLetter(31);   // AE

    aggRows.forEach((a, idx) => {
      const rn = out.length + 1;
      const row = blank();
      row[0] = idx + 1;
      row[1] = a.order.no_npp;
      row[2] = a.order.pelanggan;
      row[3] = a.order.no_spprb;
      row[4] = a.order.proyek;
      row[5] = a.order.kode_klasifikasi;
      row[6] = a.item.kode_sumber_daya;
      row[7] = a.item.type_produk;
      row[8] = a.stok;
      row[9] = a.bat;
      let countRit = 0;
      let sumBtg = 0;
      for (const [rno, qty] of a.rits) {
        if (rno >= 1 && rno <= MAX_RIT && qty > 0) {
          row[9 + rno] = qty;
          countRit++;
          sumBtg += qty;
        }
      }
      row[31] = { f: `COUNT(${ritStartCol}${rn}:${ritEndCol}${rn})`, v: countRit };
      row[32] = { f: `SUM(${ritStartCol}${rn}:${ritEndCol}${rn})`, v: sumBtg };
      row[33] = a.ket;
      out.push(row);
    });

    // Bold TOTAL bottom row with dynamic =SUM(...) formulas
    const last = out.length;
    const tr = blank();
    tr[1] = "TOTAL";
    for (let c = 11; c <= 33; c++) {
      let val = 0;
      if (c <= 31) {
        const rn = c - 10;
        aggRows.forEach((a) => { val += a.rits.get(rn) ?? 0; });
      } else if (c === 32) {
        aggRows.forEach((a) => {
          a.rits.forEach((q, rn) => { if (rn >= 1 && rn <= MAX_RIT && q > 0) val++; });
        });
      } else {
        aggRows.forEach((a) => {
          a.rits.forEach((q, rn) => { if (rn >= 1 && rn <= MAX_RIT && q > 0) val += q; });
        });
      }
      tr[c - 1] = last >= first ? { f: `SUM(${colLetter(c)}${first}:${colLetter(c)}${last})`, v: val } : 0;
    }
    out.push(tr);

    const dObj = parseYmd(tgl);
    const dd = String(dObj.getUTCDate()).padStart(2, "0");
    const mm = String(dObj.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = dObj.getUTCFullYear();

    return {
      name: `DIST ${dd}.${mm}.${yyyy}`,
      rows: out,
      merges,
      headerRows: [5, 6],
      totalRows: [out.length],
      titleRows: [1, 2, 3],
      widths: [5, 17, 26, 26, 36, 7, 15, 26, 14, 18, ...Array(MAX_RIT).fill(6.5), 11, 14, 24],
      freeze: { row: 6, col: 8 },
      kind: "distribusi" as const,
    };
  });
}

export function cellValue(c: Cell): string | number | null {
  if (c && typeof c === "object") return c.v;
  return c;
}
export function monthLabel(s: string) { return monthName(s); }
export { diffDays };

/* ---------------- Dedicated Export A: Rekap Input Produksi Harian (Form P-2) ---------------- */
export function buildProduksiP2Table(data: Data, opts: { weekStart?: string; tanggal?: string } = {}): Table {
  const itemMap = new Map(data.order_items.map((i) => [i.id, i]));
  const orderMap = new Map(data.orders.map((o) => [o.id, o]));
  const weekEnd = opts.weekStart ? addDays(opts.weekStart, 6) : null;
  const w = opts.weekStart ? weekOf(opts.weekStart) : null;

  const logs = data.production_logs
    .filter((l) => {
      if (opts.tanggal) return l.tanggal === opts.tanggal;
      if (opts.weekStart && weekEnd) return l.tanggal >= opts.weekStart && l.tanggal <= weekEnd;
      return true;
    })
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.jalur.localeCompare(b.jalur));

  const N = 16;
  const out: Cell[][] = [];
  const blank = () => Array<Cell>(N).fill(null);

  const t1 = blank(); t1[0] = "PCP - PSR - PEP — PLANT 2F PASURUAN"; out.push(t1);
  const t2 = blank(); t2[0] = "REKAPITULASI INPUT PRODUKSI HARIAN (FORM P-2 & BA)"; out.push(t2);
  const t3 = blank();
  t3[0] = opts.tanggal
    ? `Tanggal : ${fmtDateLong(opts.tanggal)}`
    : w && weekEnd
      ? `Periode : Minggu ${w.minggu} / ${w.tahun} (${fmtDateNumeric(opts.weekStart!)} s/d ${fmtDateNumeric(weekEnd)})`
      : "Semua Periode";
  out.push(t3);
  out.push(blank());

  const h = blank();
  [
    "No", "Tanggal", "Minggu Ke", "Jalur", "Shift", "No. NPP", "Pelanggan", "No. SPPrB",
    "Nama Proyek", "Tipe Produk", "Rencana (Ra)", "Realisasi (Ri)", "Deviasi (+/-)",
    "Tenaga Kerja (P/S/M)", "Status Approval", "Keterangan",
  ].forEach((x, i) => (h[i] = x));
  out.push(h);

  const first = out.length + 1;
  let sumRa = 0;
  let sumRi = 0;
  logs.forEach((l, idx) => {
    const rn = out.length + 1;
    const it = itemMap.get(l.order_item_id);
    const ord = it ? orderMap.get(it.order_id) : undefined;
    const diff = l.ri_realisasi - l.ra_rencana;
    sumRa += l.ra_rencana;
    sumRi += l.ri_realisasi;
    const tk =
      l.tenaga_kerja_p !== null || l.tenaga_kerja_s !== null || l.tenaga_kerja_m !== null
        ? `${l.tenaga_kerja_p ?? "-"}/${l.tenaga_kerja_s ?? "-"}/${l.tenaga_kerja_m ?? "-"}`
        : "-";
    const row = blank();
    row[0] = idx + 1;
    row[1] = l.tanggal;
    row[2] = l.minggu_ke;
    row[3] = l.jalur;
    row[4] = l.shift;
    row[5] = ord?.no_npp ?? "-";
    row[6] = ord?.pelanggan ?? "-";
    row[7] = ord?.no_spprb ?? "-";
    row[8] = ord?.proyek ?? "-";
    row[9] = it?.type_produk ?? "-";
    row[10] = l.ra_rencana;
    row[11] = l.ri_realisasi;
    row[12] = { f: `L${rn}-K${rn}`, v: diff };
    row[13] = tk;
    row[14] = l.status_approval;
    row[15] = l.keterangan ?? "";
    out.push(row);
  });

  const last = out.length;
  const tr = blank();
  tr[1] = "TOTAL";
  if (last >= first) {
    tr[10] = { f: `SUM(K${first}:K${last})`, v: sumRa };
    tr[11] = { f: `SUM(L${first}:L${last})`, v: sumRi };
    tr[12] = { f: `SUM(M${first}:M${last})`, v: sumRi - sumRa };
  } else {
    tr[10] = 0; tr[11] = 0; tr[12] = 0;
  }
  out.push(tr);

  return {
    name: "REKAP PRODUKSI P-2",
    rows: out,
    merges: [],
    headerRows: [5],
    totalRows: [out.length],
    titleRows: [1, 2, 3],
    widths: [5, 12, 11, 11, 8, 17, 28, 28, 38, 28, 13, 14, 13, 18, 16, 28],
    freeze: { row: 5, col: 4 },
    kind: "produksi",
  };
}

/* ---------------- Dedicated Export B: Rekap Input Distribusi & Ritase Truk ---------------- */
export function buildDistribusiLogTable(data: Data, opts: { weekStart?: string; tanggal?: string } = {}): Table {
  const itemMap = new Map(data.order_items.map((i) => [i.id, i]));
  const orderMap = new Map(data.orders.map((o) => [o.id, o]));
  const weekEnd = opts.weekStart ? addDays(opts.weekStart, 6) : null;
  const w = opts.weekStart ? weekOf(opts.weekStart) : null;

  const logs = data.distribution_logs
    .filter((l) => {
      if (opts.tanggal) return l.tanggal === opts.tanggal;
      if (opts.weekStart && weekEnd) return l.tanggal >= opts.weekStart && l.tanggal <= weekEnd;
      return true;
    })
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.nomor_rit - b.nomor_rit);

  const N = 13;
  const out: Cell[][] = [];
  const blank = () => Array<Cell>(N).fill(null);

  const t1 = blank(); t1[0] = "PCP - PSR - PEP — PLANT 2F PASURUAN"; out.push(t1);
  const t2 = blank(); t2[0] = "REKAPITULASI INPUT DISTRIBUSI & RITASE TRUK"; out.push(t2);
  const t3 = blank();
  t3[0] = opts.tanggal
    ? `Tanggal : ${fmtDateLong(opts.tanggal)}`
    : w && weekEnd
      ? `Periode : Minggu ${w.minggu} / ${w.tahun} (${fmtDateNumeric(opts.weekStart!)} s/d ${fmtDateNumeric(weekEnd)})`
      : "Semua Periode";
  out.push(t3);
  out.push(blank());

  const h = blank();
  [
    "No", "Tanggal", "No. NPP", "Pelanggan", "No. SPPrB", "Nama Proyek", "Tipe Produk",
    "Jenis Stok", "No. BAT", "No. Polisi Truk", "Nomor Rit", "Qty Batang", "Keterangan",
  ].forEach((x, i) => (h[i] = x));
  out.push(h);

  const first = out.length + 1;
  let sumQty = 0;
  logs.forEach((l, idx) => {
    const it = itemMap.get(l.order_item_id);
    const ord = it ? orderMap.get(it.order_id) : undefined;
    sumQty += l.qty_batang;
    const row = blank();
    row[0] = idx + 1;
    row[1] = l.tanggal;
    row[2] = ord?.no_npp ?? "-";
    row[3] = ord?.pelanggan ?? "-";
    row[4] = ord?.no_spprb ?? "-";
    row[5] = ord?.proyek ?? "-";
    row[6] = it?.type_produk ?? "-";
    row[7] = l.jenis_stok === "AKTIF" ? "Aktif" : "Titipan";
    row[8] = l.nomor_bat ?? "-";
    row[9] = l.no_polisi_truk ?? "-";
    row[10] = l.nomor_rit;
    row[11] = l.qty_batang;
    row[12] = l.keterangan ?? "";
    out.push(row);
  });

  const last = out.length;
  const tr = blank();
  tr[1] = "TOTAL";
  tr[11] = last >= first ? { f: `SUM(L${first}:L${last})`, v: sumQty } : 0;
  out.push(tr);

  return {
    name: "REKAP RITASE",
    rows: out,
    merges: [],
    headerRows: [5],
    totalRows: [out.length],
    titleRows: [1, 2, 3],
    widths: [5, 12, 17, 28, 28, 38, 28, 13, 20, 15, 11, 13, 28],
    freeze: { row: 5, col: 3 },
    kind: "distribusi_log",
  };
}

/* ---------------- Dedicated Export C: Pendatangan & Penerimaan (Material / Suku Cadang / BBM) ---------------- */
export function buildInventoryTable(
  data: Pick<Dataset, "inventory_items" | "inventory_transactions">,
  kategori: InventoryKategori,
  tanggal: string,
): Table {
  const katLabel = kategori === "MATERIAL" ? "MATERIAL STRATEGIS (MATGIS)" : kategori === "SUKU_CADANG" ? "SUKU CADANG" : "BBM & PELUMAS";
  const items = (data.inventory_items ?? []).filter((i) => i.kategori === kategori);
  const txs = data.inventory_transactions ?? [];

  const beforeNet = new Map<string, number>();
  const dayIn = new Map<string, number>();
  const dayOut = new Map<string, number>();
  for (const tx of txs) {
    if (tx.tanggal < tanggal) {
      beforeNet.set(tx.item_id, (beforeNet.get(tx.item_id) ?? 0) + (tx.pendatangan || 0) - (tx.pemakaian || 0));
    } else if (tx.tanggal === tanggal) {
      dayIn.set(tx.item_id, (dayIn.get(tx.item_id) ?? 0) + (tx.pendatangan || 0));
      dayOut.set(tx.item_id, (dayOut.get(tx.item_id) ?? 0) + (tx.pemakaian || 0));
    }
  }

  const N = 10;
  const out: Cell[][] = [];
  const blank = () => Array<Cell>(N).fill(null);

  const t1 = blank(); t1[0] = "PCP - PSR - PEP — PLANT 2F PASURUAN"; out.push(t1);
  const t2 = blank(); t2[0] = `LAPORAN PENDATANGAN & PEMAKAIAN ${katLabel}`; out.push(t2);
  const t3 = blank(); t3[0] = `Tanggal : ${fmtDateLong(tanggal)}`; out.push(t3);
  out.push(blank());

  const h = blank();
  [
    "No", "KSD / Kode", "Jenis Item", "Satuan", "Volume / Stok Lalu",
    "Pendatangan", "Pemakaian (Per Hari)", "Stok Saat Ini (Saldo Akhir)", "Umur Stok (Hari)", "Status",
  ].forEach((x, i) => (h[i] = x));
  out.push(h);

  const first = out.length + 1;
  let sumLalu = 0, sumIn = 0, sumOut = 0, sumAkhir = 0;

  items.forEach((it, idx) => {
    const rn = out.length + 1;
    const stokLalu = Math.max(0, Math.round(((it.stok_awal || 0) + (beforeNet.get(it.id) ?? 0)) * 1000) / 1000);
    const pend = Math.round((dayIn.get(it.id) ?? 0) * 1000) / 1000;
    const pem = Math.round((dayOut.get(it.id) ?? 0) * 1000) / 1000;
    const saldo = Math.max(0, Math.round((stokLalu + pend - pem) * 1000) / 1000);
    const umur = pem > 0 ? Math.round((saldo / pem) * 100) / 100 : null;
    const status = saldo <= 0 ? "HABIS" : umur !== null && umur < 5 ? "KRITIS" : "AMAN";

    sumLalu += stokLalu;
    sumIn += pend;
    sumOut += pem;
    sumAkhir += saldo;

    const row = blank();
    row[0] = idx + 1;
    row[1] = it.kode_sd;
    row[2] = it.nama_item;
    row[3] = it.satuan;
    row[4] = stokLalu;
    row[5] = pend;
    row[6] = pem;
    row[7] = { f: `MAX(0,E${rn}+F${rn}-G${rn})`, v: saldo };
    row[8] = umur !== null ? { f: `IF(G${rn}>0,H${rn}/G${rn},0)`, v: umur } : "-";
    row[9] = status;
    out.push(row);
  });

  const last = out.length;
  const tr = blank();
  tr[2] = "TOTAL";
  if (last >= first) {
    tr[4] = { f: `SUM(E${first}:E${last})`, v: Math.round(sumLalu * 100) / 100 };
    tr[5] = { f: `SUM(F${first}:F${last})`, v: Math.round(sumIn * 100) / 100 };
    tr[6] = { f: `SUM(G${first}:G${last})`, v: Math.round(sumOut * 100) / 100 };
    tr[7] = { f: `SUM(H${first}:H${last})`, v: Math.round(sumAkhir * 100) / 100 };
  } else {
    tr[4] = 0; tr[5] = 0; tr[6] = 0; tr[7] = 0;
  }
  out.push(tr);

  return {
    name: kategori === "MATERIAL" ? "MATGIS MATERIAL" : kategori === "SUKU_CADANG" ? "SUKU CADANG" : "BBM",
    rows: out,
    merges: [],
    headerRows: [5],
    totalRows: [out.length],
    titleRows: [1, 2, 3],
    widths: [5, 14, 34, 9, 18, 15, 18, 22, 16, 12],
    freeze: { row: 5, col: 3 },
    kind: "inventory",
  };
}
