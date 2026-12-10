/**
 * Excel → dataset parser shared by `scripts/seed-wika-data.ts` and the web "Import Excel" endpoint.
 * Handles merged cells, stacked order headers (NPP / Pelanggan / SPPrB / Proyek in column B),
 * shared formulas (cached results), #REF!/#DIV/0! (sanitised) and ignores legacy / macro-artifact sheets.
 */
import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import type { Dataset } from "./types";

export const WEEK = 44;
export const YEAR = 2026;
export const WEEK_DATES = ["2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25"];
export const AS_OF = "2026-11-24";
const NOW = "2026-11-24T08:00:00.000Z";

type Kat = "TL" | "TP_BULAT" | "TP_KOTAK" | "PRACETAK";
type Row = Record<string, unknown>;
// ---------- helpers ----------
const uuid = (key: string) => {
  const h = createHash("sha1").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const normKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

function raw(c: ExcelJS.Cell): unknown {
  let v: unknown = c.value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as Record<string, unknown>;
    if ("result" in o) v = o.result;
    else if (Array.isArray(o.richText)) v = (o.richText as { text: string }[]).map((t) => t.text).join("");
    else if ("text" in o) v = o.text;
    else if ("error" in o) v = null;
    else v = null;
  }
  if (v && typeof v === "object" && !(v instanceof Date)) v = null; // nested error objects etc.
  if (typeof v === "string" && /^#(REF|DIV\/0|N\/A|VALUE|NAME|NUM)/.test(v)) return null;
  return v ?? null;
}
const str = (c: ExcelJS.Cell) => {
  const v = raw(c);
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, " ").trim();
};
const num = (c: ExcelJS.Cell): number | null => {
  const v = raw(c);
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
};
const dateOf = (c: ExcelJS.Cell): string | null => {
  const v = raw(c);
  if (v instanceof Date && !isNaN(v.getTime())) {
    const y = v.getUTCFullYear();
    if (y >= 2015 && y <= 2030) return v.toISOString().slice(0, 10);
  }
  return null;
};
const int = (n: number | null) => (n === null ? 0 : Math.round(n));

function kodeFromSpprb(s: string, fallback: string): string {
  const m = s.toUpperCase().match(/\/(PO|PI|RT|HD|BR|RY|MR|OT)\//);
  return m ? m[1] : fallback;
}
function wilayahFromSpprb(s: string): string | null {
  const m = s.toUpperCase().match(/(?:WP|SA)[-. ]?(VI|IV|V|III|II|I)\b/);
  if (!m) return null;
  return ({ IV: "WP-4 (Balikpapan/Kalimantan)", V: "WP-5 (Surabaya/Jatim)", VI: "WP-6 (Sulawesi)", III: "WP-3", II: "WP-2", I: "WP-1" } as Record<string, string>)[m[1]] ?? null;
}
function wilayahFromHeader(s: string): string | null {
  const u = s.toUpperCase();
  if (/WP\.?\s*4|BALIKPAPAN/.test(u)) return "WP-4 (Balikpapan/Kalimantan)";
  if (/WP\.?\s*6|SULAWESI/.test(u)) return "WP-6 (Sulawesi)";
  if (/WP\.?\s*5|\b5\b|SURABAYA/.test(u)) return "WP-5 (Surabaya/Jatim)";
  return null;
}
function katFromKode(kode: string, type: string): Kat {
  if (kode === "PO") return "TL";
  if (kode === "PI") return /^(\d+)\.\1\./.test(type.trim()) ? "TP_KOTAK" : "TP_BULAT";
  return "PRACETAK";
}
const cleanSpprb = (s: string) => s.replace(/\s+/g, "").replace(/SPPrB/i, "SPPRB").replace(/\/P\s*(\d+)$/i, "/P$1");

// ---------- in-memory model ----------
interface Order {
  id: string; no_npp: string; no_spprb: string; pelanggan: string; proyek: string;
  wilayah_penjualan: string | null; kode_klasifikasi: string; kategori_sheet: Kat;
  tanggal_penerimaan_spprb: string | null; jalur_default: string | null; created_at: string; updated_at: string;
}
interface Item {
  id: string; order_id: string; kode_sumber_daya: string; type_produk: string; qty_spprb: number;
  prod_sd_minggu_lalu: number; dist_sd_minggu_lalu: number; volume_m3_per_unit: number | null;
  harga_satuan: number | null; lokasi: string | null; keterangan: string | null; created_at: string;
}
const orders: Order[] = [];
const items: Item[] = [];
const prodLogs: Row[] = [];
const distLogs: Row[] = [];
const titipan: Row[] = [];
const proyekBerjalan: Row[] = [];
const report: string[] = [];

const orderIndex = new Map<string, Order[]>(); // by normalized NPP
const itemKeyIndex = new Map<string, Item>(); // npp|type
function addOrder(o: Omit<Order, "id" | "created_at" | "updated_at">): Order {
  const id = uuid(`order|${o.no_npp}|${o.no_spprb}|${orders.length}`);
  const ord: Order = { id, created_at: NOW, updated_at: NOW, ...o };
  orders.push(ord);
  const k = normKey(o.no_npp);
  orderIndex.set(k, [...(orderIndex.get(k) ?? []), ord]);
  return ord;
}
function addItem(ord: Order, p: Partial<Item> & { kode_sumber_daya: string; type_produk: string }): Item {
  const it: Item = {
    id: uuid(`item|${ord.id}|${p.kode_sumber_daya}|${p.type_produk}|${items.length}`),
    order_id: ord.id, qty_spprb: 0, prod_sd_minggu_lalu: 0, dist_sd_minggu_lalu: 0,
    volume_m3_per_unit: null, harga_satuan: null, lokasi: null, keterangan: null, created_at: NOW, ...p,
  } as Item;
  items.push(it);
  const k = `${normKey(ord.no_npp)}|${normKey(it.type_produk)}`;
  if (!itemKeyIndex.has(k)) itemKeyIndex.set(k, it);
  return it;
}
const orderOf = (it: Item) => orders.find((o) => o.id === it.order_id)!;

// ---------- 1. ADPROD monitoring sheets ----------
interface Cfg { kat: Kat; kode: number; type: number; qty: number; tgl: number; pLL: number; pD: number; dLL: number; dD: number; aktif: number; lok: number; ket?: number; fallbackKode: string }
const SHEETS: Record<string, Cfg> = {
  PRACETAK: { kat: "PRACETAK", kode: 4, type: 5, qty: 6, tgl: 7, pLL: 9, pD: 10, dLL: 20, dD: 21, aktif: 31, lok: 34, ket: 35, fallbackKode: "RT" },
  "TP KOTAK": { kat: "TP_KOTAK", kode: 3, type: 4, qty: 5, tgl: 6, pLL: 8, pD: 9, dLL: 19, dD: 20, aktif: 30, lok: 34, fallbackKode: "PI" },
  "TP.BULAT": { kat: "TP_BULAT", kode: 4, type: 5, qty: 6, tgl: 7, pLL: 9, pD: 10, dLL: 20, dD: 21, aktif: 31, lok: 34, fallbackKode: "PI" },
  "TL.2026": { kat: "TL", kode: 3, type: 4, qty: 5, tgl: 6, pLL: 7, pD: 8, dLL: 18, dD: 19, aktif: 29, lok: 33, fallbackKode: "PO" },
};

function parseMonitoring(wb: ExcelJS.Workbook) {
  for (const [name, cfg] of Object.entries(SHEETS)) {
    const ws = wb.getWorksheet(name);
    if (!ws) { report.push(`!! sheet ${name} not found`); continue; }
    let wilayah: string | null = cfg.kat === "TL" ? null : "WP-5 (Surabaya/Jatim)";
    let cur: Order | null = null;
    let pending: { npp: string; pelanggan: string; spprb: string; proyek: string; tgl: string | null; w: string | null } | null = null;
    let before = items.length;
    const rows = ws.rowCount;
    // First collect rows â†’ blocks (order header stacked lines) then items attach on the fly.
    let blockItems: { it: Item; row: number }[] = [];
    const flush = () => {
      if (!pending) return;
      blockItems = [];
    };
    for (let r = 10; r <= rows; r++) {
      const row = ws.getRow(r);
      const B = str(row.getCell(2));
      if (/WILAYAH PENJUALAN/i.test(B)) { wilayah = wilayahFromHeader(B) ?? wilayah; cur = null; pending = null; continue; }
      if (/^TOTAL/i.test(B)) { cur = null; pending = null; continue; }
      const npp = B.match(/NPP\s*:?\s*(.+)$/i);
      if (npp) {
        flush();
        pending = { npp: npp[1].trim(), pelanggan: "", spprb: "", proyek: "", tgl: null, w: wilayah };
        cur = null;
      } else if (pending && B) {
        if (/^proyek/i.test(B)) pending.proyek = B.replace(/^proyek\s*:?\s*/i, "").trim();
        else if (/SPPR?B/i.test(B) && /\d+\/[A-Z]{2}\//i.test(B)) pending.spprb = cleanSpprb(B);
        else if (!pending.pelanggan && !/prioritas/i.test(B)) pending.pelanggan = B;
        if (cur) { // keep the order record in sync as stacked lines arrive
          cur.pelanggan = pending.pelanggan; cur.proyek = pending.proyek; cur.no_spprb = pending.spprb;
        }
      }
      // item row?
      const kode = str(row.getCell(cfg.kode));
      const type = str(row.getCell(cfg.type));
      const qty = num(row.getCell(cfg.qty));
      if (!pending || !type || !kode || kode === type) continue;
      const pLL = num(row.getCell(cfg.pLL));
      const dLL = num(row.getCell(cfg.dLL));
      const pDays = WEEK_DATES.map((_, i) => num(row.getCell(cfg.pD + i)));
      const dDays = WEEK_DATES.map((_, i) => num(row.getCell(cfg.dD + i)));
      const hasAct = [pLL, dLL, ...pDays, ...dDays].some((x) => x && x > 0);
      if (!(qty && qty > 0) && !hasAct) continue; // empty placeholder lines
      if (!cur) {
        // create order lazily on first item (header lines may follow after NPP row)
        cur = addOrder({
          no_npp: pending.npp, no_spprb: pending.spprb, pelanggan: pending.pelanggan, proyek: pending.proyek,
          wilayah_penjualan: pending.w, kode_klasifikasi: cfg.fallbackKode, kategori_sheet: cfg.kat,
          tanggal_penerimaan_spprb: null, jalur_default: null,
        });
      }
      const tgl = dateOf(row.getCell(cfg.tgl));
      if (tgl && !cur.tanggal_penerimaan_spprb) cur.tanggal_penerimaan_spprb = tgl;
      const lok = str(row.getCell(cfg.lok));
      const ket = cfg.ket ? str(row.getCell(cfg.ket)) : "";
      const it = addItem(cur, {
        kode_sumber_daya: kode, type_produk: type, qty_spprb: int(qty),
        prod_sd_minggu_lalu: int(pLL), dist_sd_minggu_lalu: int(dLL),
        lokasi: lok || null, keterangan: ket || null,
      });
      if (lok && !cur.jalur_default) cur.jalur_default = lok;
      // ADPROD rollup production logs per day
      pDays.forEach((v, i) => {
        if (v && v > 0) prodLogs.push({
          _item: it.id, tanggal: WEEK_DATES[i], jalur: "ADPROD", shift: "P", ra_rencana: int(v), ri_realisasi: int(v), source: "ADPROD",
        });
      });
      (it as unknown as Row)._dDays = dDays.map((x) => int(x));
    }
    report.push(`${name}: +${items.length - before} items`);
  }
  // post-process: derive kode_klasifikasi / wilayah from SPPrB once stacked headers are final
  for (const o of orders) {
    o.kode_klasifikasi = kodeFromSpprb(o.no_spprb, o.kode_klasifikasi);
    o.wilayah_penjualan = wilayahFromSpprb(o.no_spprb) ?? o.wilayah_penjualan;
  }
}

// ---------- 2. Distribution workbook ----------
function parseDistribution(wb: ExcelJS.Workbook) {
  let created = 0, matched = 0, unmatched: string[] = [];
  const sections = new Set<string>();
  const colTags = new Set<string>();
  for (const ws of wb.worksheets) {
    const m = ws.name.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (!m) continue;
    const tanggal = `${m[3]}-${m[2]}-${m[1]}`;
    let cur: { npp: string; pelanggan: string; spprb: string; proyek: string; stok: "AKTIF" | "TITIPAN"; order?: Order } | null = null;
    for (let r = 7; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const tag = str(row.getCell(2));
      const C = str(row.getCell(3));
      const prod = str(row.getCell(5));
      if (tag) colTags.add(tag);
      const npp = C.match(/NPP\s*:?\s*(.+)$/i);
      if (npp) {
        cur = { npp: npp[1].trim(), pelanggan: "", spprb: "", proyek: "", stok: /^T/i.test(tag) ? "TITIPAN" : "AKTIF" };
      } else if (C && /^(TIANG|TOTAL|PRACETAK|JUMLAH)/i.test(C) && !prod) {
        sections.add(C); cur = null; continue;
      } else if (cur && C) {
        if (/^proyek/i.test(C)) cur.proyek = C.replace(/^proyek\s*:?\s*/i, "").trim();
        else if (/\d+\/[A-Z]{2}\//i.test(C)) cur.spprb = cleanSpprb(C);
        else if (!cur.pelanggan) cur.pelanggan = C;
      }
      if (!cur || !prod) continue;
      // resolve order item
      let it = itemKeyIndex.get(`${normKey(cur.npp)}|${normKey(prod)}`);
      if (it) matched++;
      else {
        let ord = (orderIndex.get(normKey(cur.npp)) ?? [])[0];
        if (!ord) {
          const kode = kodeFromSpprb(cur.spprb, "OT");
          ord = addOrder({
            no_npp: cur.npp, no_spprb: cur.spprb, pelanggan: cur.pelanggan, proyek: cur.proyek,
            wilayah_penjualan: wilayahFromSpprb(cur.spprb) ?? "WP-5 (Surabaya/Jatim)", kode_klasifikasi: kode,
            kategori_sheet: katFromKode(kode, prod), tanggal_penerimaan_spprb: null, jalur_default: null,
          });
        }
        it = addItem(ord, { kode_sumber_daya: "-", type_produk: prod, keterangan: "Tercatat di rekap distribusi, belum ada di monitoring ADPROD" });
        created++;
        unmatched.push(`${cur.npp} | ${prod}`);
      }
      for (let rit = 1; rit <= 21; rit++) {
        const v = num(row.getCell(5 + rit));
        if (v && v > 0) distLogs.push({
          _item: it.id, tanggal, jenis_stok: cur.stok, nomor_rit: rit, qty_batang: int(v), nomor_bat: null, no_polisi_truk: null, keterangan: null,
        });
      }
    }
  }
  report.push(`Distribusi: matched rows=${matched}, new items=${created}, tags=${[...colTags].join(",")}, sections=${[...sections].join(" ; ")}`);
  report.push(`  unmatched sample: ${unmatched.slice(0, 12).join(" || ")}`);
}

// ---------- 3. Stock titipan ----------
function parseTitipan(wb: ExcelJS.Workbook) {
  const ws = wb.getWorksheet("LAPORAN STOCK TITIPAN ");
  if (!ws) return;
  let cur: { npp: string; pelanggan: string; spprb: string; proyek: string } | null = null;
  let lastBat = "";
  let section = "";
  let made = 0;
  for (let r = 16; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const A = str(row.getCell(2));
    const C = str(row.getCell(3));
    if (/^[IV]+\.?\s*[ab]?\.?$/i.test(A) && C) { section = C; cur = null; continue; }
    if (/TOTAL/i.test(A + C + str(row.getCell(5)))) { cur = null; continue; }
    if (/^\d+$/.test(A)) cur = { npp: "", pelanggan: "", spprb: "", proyek: "" };
    if (cur && C) {
      const nm = C.match(/NPP\s*:?\s*(.+)$/i);
      if (nm) cur.npp = nm[1].trim();
      else if (/^proyek/i.test(C)) cur.proyek = C.replace(/^proyek\s*:?\s*/i, "").trim();
      else if (/\d+\/[A-Z]{2}\//i.test(C)) cur.spprb = cleanSpprb(C);
      else if (/^\d{2}[.,]?\d?[A-Z]?[.,]?\d{3,4}[.,]?[A-Z]{2}$/i.test(C.replace(/\s/g, ""))) cur.npp = cur.npp || C;
      else if (!cur.pelanggan && !(C.length < 3)) cur.pelanggan = C;
      else if (!cur.proyek) cur.proyek = C;
    }
    const type = str(row.getCell(5));
    if (!cur || !type) continue;
    const kode = str(row.getCell(4));
    const bat = str(row.getCell(11));
    if (bat) lastBat = bat;
    const sLalu = num(row.getCell(12)) ?? 0;
    const baru = num(row.getCell(13)) ?? 0;
    const qtyAwal = Math.round(sLalu + baru);
    const days = [15, 16, 17, 18, 19, 20, 21].map((c) => int(num(row.getCell(c))));
    const posisi = num(row.getCell(24));
    if (qtyAwal <= 0) continue;
    if ((posisi ?? qtyAwal - days.reduce((a, b) => a + b, 0)) <= 0 && days.every((d) => d === 0)) continue;
    const vol = num(row.getCell(26));
    const harga = num(row.getCell(25));
    const perUnitVol = num(row.getCell(37));
    const tglKet = dateOf(row.getCell(36));
    // resolve to an order item
    const npp = cur.npp || "TANPA-NPP";
    let it = itemKeyIndex.get(`${normKey(npp)}|${normKey(type)}`);
    if (!it) {
      let ord = (orderIndex.get(normKey(npp)) ?? []).find((o) => o.no_spprb === cur!.spprb) ?? (orderIndex.get(normKey(npp)) ?? [])[0];
      if (!ord) {
        const kc = kodeFromSpprb(cur.spprb, /POLES/i.test(section) ? "PO" : "PI");
        ord = addOrder({
          no_npp: npp, no_spprb: cur.spprb, pelanggan: cur.pelanggan || "-", proyek: cur.proyek,
          wilayah_penjualan: wilayahFromSpprb(cur.spprb), kode_klasifikasi: kc, kategori_sheet: katFromKode(kc, type),
          tanggal_penerimaan_spprb: tglKet, jalur_default: null,
        });
      }
      it = addItem(ord, {
        kode_sumber_daya: kode || "-", type_produk: type, qty_spprb: Math.max(qtyAwal, int(num(row.getCell(6)))),
        prod_sd_minggu_lalu: qtyAwal, keterangan: "Stock titipan (legacy)",
      });
    }
    if (perUnitVol && !it.volume_m3_per_unit) it.volume_m3_per_unit = Math.round(perUnitVol * 10000) / 10000;
    else if (vol && qtyAwal && !it.volume_m3_per_unit) it.volume_m3_per_unit = Math.round((vol / qtyAwal) * 10000) / 10000;
    let tanggalBat = baru > 0 ? AS_OF : tglKet;
    const bm = (bat || lastBat).match(/\/(\d{2})\/(\d{4})/);
    if (!tanggalBat && bm) tanggalBat = `${bm[2]}-${bm[1]}-01`;
    if (!tanggalBat) tanggalBat = orderOf(it).tanggal_penerimaan_spprb ?? "2025-01-01";
    const bid = uuid(`bat|${it.id}|${bat}|${r}`);
    titipan.push({
      id: bid, _item: it.id, nomor_bat: bat || `BAT-LAMA/${normKey(npp)}`, tanggal_bat: tanggalBat, qty_awal: qtyAwal,
      volume_m3: vol !== null && vol > 0 ? Math.round(vol * 1000) / 1000 : null, nilai_rp: harga && harga > 0 ? Math.round(harga) : null, created_at: NOW,
    });
    // distribution of titipan this week
    days.forEach((q, i) => {
      if (q > 0) distLogs.push({
        _item: it!.id, tanggal: WEEK_DATES[i], jenis_stok: "TITIPAN", nomor_rit: 1, qty_batang: q, nomor_bat: bat || `BAT-LAMA/${normKey(npp)}`,
        no_polisi_truk: null, keterangan: "Dari laporan stock titipan",
      });
    });
    made++;
  }
  report.push(`Titipan: ${made} BAT records`);
}

// ---------- 4. Proyek berjalan ----------
function parseProyekBerjalan(wb: ExcelJS.Workbook) {
  const ws = wb.getWorksheet("Proyek berjalan");
  if (!ws) return;
  for (let r = 6; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const jalur = str(row.getCell(1));
    const pel = str(row.getCell(2));
    const type = str(row.getCell(3));
    if (!type || /TOTAL/i.test(type)) continue;
    const spprb = num(row.getCell(4));
    const prod = num(row.getCell(5));
    if (!pel && !spprb) continue;
    const q = int(spprb), p = int(prod);
    proyekBerjalan.push({
      jalur, pelanggan: pel, type_produk: type, qty_spprb: q, prod_sd_hari_ini: p, sisa_produksi: p - q,
      stock_aktif: int(num(row.getCell(7))), progres_pct: q > 0 ? Math.min(100, Math.round((p / q) * 1000) / 10) : 0,
    });
  }
  report.push(`Proyek berjalan: ${proyekBerjalan.length} rows`);
}

// ---------- 5. Form P-2 sample (scan0008.jpg, Jumat 20 Nov 2026) ----------
function buildP2Sample() {
  const find = (npp: RegExp | null, typeRe: RegExp) =>
    items.find((i) => typeRe.test(i.type_produk) && (!npp || npp.test(orderOf(i).no_npp)));
  const tp = (s: string) => new RegExp(s.replace(/[.]/g, "\\."), "i");
  let trestleOrder = orders.find((o) => /trestle/i.test(o.proyek));
  const spec: { it: Item | undefined; label: string; cells: [string, number][] }[] = [
    { it: undefined, label: "Trestle Slab S1 (1850x3300x200)", cells: [["VII/P", 3], ["VII/M", 2]] },
    { it: undefined, label: "Trestle Beam LB1 (700x550x6650)", cells: [["VII/M", 1]] },
    { it: find(null, /^W\.600\.A\.1000\.15/i), label: "W 600 A 1000 15", cells: [["VIII/P", 8], ["VIII/M", 4]] },
    { it: find(/1293/, tp("40.40.A.M.10.9,53")), label: "40.40 AM 10.9,53 SM K10", cells: [["VIII/M", 6]] },
    { it: find(/1293/, tp("40.40.A.U.10.9,53")), label: "40.40 AU 10.9,53 SM K10", cells: [["VIII/M", 4]] },
    { it: find(/1293/, tp("40.40.A.B.10.9,53")), label: "40.40 AB 10.9,53 SM K10", cells: [["VIII/M", 2]] },
  ];
  // Trestle products are not in the ADPROD workbook â†’ register them as an "OT" (Other) order so P-2 can reference them.
  if (!trestleOrder) {
    trestleOrder = addOrder({
      no_npp: "26.1E.TRESTLE", no_spprb: "OT/SPPRB/XI/SA-V/2026/TRESTLE", pelanggan: "Proyek Trestle (Sampel Form P-2)",
      proyek: "Trestle Slab & Beam (sampel dari Form P-2 20 Nov 2026)", wilayah_penjualan: "WP-5 (Surabaya/Jatim)",
      kode_klasifikasi: "OT", kategori_sheet: "PRACETAK", tanggal_penerimaan_spprb: "2026-11-19", jalur_default: "VII",
    });
    spec[0].it = addItem(trestleOrder, { kode_sumber_daya: "TRS-S1", type_produk: "Trestle Slab S1 (1850x3300x200)", qty_spprb: 20, keterangan: "Sampel Form P-2" });
    spec[1].it = addItem(trestleOrder, { kode_sumber_daya: "TRB-LB1", type_produk: "Trestle Beam LB1 (700x550x6650)", qty_spprb: 10, keterangan: "Sampel Form P-2" });
  }
  const tanggal = "2026-11-20";
  // remove ADPROD roll-ups for covered item/day (P-2 is the source of truth)
  const covered = new Set(spec.filter((s) => s.it).map((s) => s.it!.id));
  for (let i = prodLogs.length - 1; i >= 0; i--) {
    if (prodLogs[i].tanggal === tanggal && covered.has(prodLogs[i]._item as string)) prodLogs.splice(i, 1);
  }
  const tk: Record<string, [number | null, number | null, number | null]> = { "VII": [3, null, 4], "VIII": [9, 9, 9] };
  let n = 0;
  for (const s of spec) {
    if (!s.it) { report.push(`!! P-2 item not found: ${s.label}`); continue; }
    for (const [jalur, v] of s.cells) {
      const jl = jalur.split("/")[0];
      const shift = jalur.endsWith("/P") ? "P" : "M";
      prodLogs.push({
        _item: s.it.id, tanggal, jalur, shift, ra_rencana: v, ri_realisasi: v, source: "P2",
        tenaga_kerja_p: tk[jl][0], tenaga_kerja_s: tk[jl][1], tenaga_kerja_m: tk[jl][2],
        keterangan: s.label, status_approval: "DISETUJUI", nama_kkr: "KKR Jalur " + jl, nama_pemeriksa: "INDRA H",
        nama_mengetahui: "SATRIA A.P ST", approved_at: "2026-11-20T16:30:00.000Z",
      });
      n++;
    }
  }
  report.push(`P-2 sample: ${n} lines`);
}


export interface BuildOptions {
  adprod?: ExcelJS.Workbook | null;
  dist?: ExcelJS.Workbook | null;
  withP2Sample?: boolean;
  sources?: string[];
}

export function buildDataset(opts: BuildOptions): { dataset: Dataset; report: string[]; extra: { orphans: number } } {
  orders.length = 0; items.length = 0; prodLogs.length = 0; distLogs.length = 0; titipan.length = 0;
  proyekBerjalan.length = 0; report.length = 0; orderIndex.clear(); itemKeyIndex.clear();

  if (opts.adprod) parseMonitoring(opts.adprod);
  if (opts.dist) parseDistribution(opts.dist);
  if (opts.adprod) { parseTitipan(opts.adprod); parseProyekBerjalan(opts.adprod); }
  if (opts.withP2Sample) buildP2Sample();

  const finalProd = prodLogs.map((l, i) => {
    const jalurShift = String(l.jalur);
    const tgl = String(l.tanggal);
    return {
      id: uuid(`prod|${i}|${l._item}|${tgl}|${jalurShift}`),
      tanggal: tgl, minggu_ke: WEEK, tahun: YEAR, jalur: jalurShift, shift: (l.shift ?? "P") as "P",
      order_item_id: l._item as string, ra_rencana: l.ra_rencana as number, ri_realisasi: l.ri_realisasi as number,
      selisih: (l.ri_realisasi as number) - (l.ra_rencana as number),
      tenaga_kerja_p: (l.tenaga_kerja_p ?? null) as number | null, tenaga_kerja_s: (l.tenaga_kerja_s ?? null) as number | null,
      tenaga_kerja_m: (l.tenaga_kerja_m ?? null) as number | null,
      keterangan: (l.keterangan ?? (l.source === "ADPROD" ? "Rekap harian ADPROD (impor Excel)" : null)) as string | null,
      status_approval: (l.status_approval ?? "DISETUJUI") as "DISETUJUI", nama_kkr: (l.nama_kkr ?? "Rekap ADPROD") as string,
      nama_pemeriksa: (l.nama_pemeriksa ?? null) as string | null, nama_mengetahui: (l.nama_mengetahui ?? null) as string | null,
      approved_at: (l.approved_at ?? NOW) as string, created_at: NOW,
    };
  });
  const finalDist = distLogs.map((l, i) => ({
    id: uuid(`dist|${i}|${l._item}|${l.tanggal}|${l.nomor_rit}|${l.jenis_stok}`),
    tanggal: l.tanggal as string, minggu_ke: WEEK, tahun: YEAR, order_item_id: l._item as string,
    jenis_stok: l.jenis_stok as "AKTIF", nomor_rit: l.nomor_rit as number, qty_batang: l.qty_batang as number,
    nomor_bat: l.nomor_bat as string | null, no_polisi_truk: l.no_polisi_truk as string | null,
    keterangan: l.keterangan as string | null, created_at: NOW,
  }));
  const finalTit = titipan.map((t) => ({
    id: t.id as string, order_item_id: t._item as string, nomor_bat: t.nomor_bat as string, tanggal_bat: t.tanggal_bat as string,
    qty_awal: t.qty_awal as number, volume_m3: t.volume_m3 as number | null, nilai_rp: t.nilai_rp as number | null, created_at: t.created_at as string,
  }));
  const ids = new Set(items.map((i) => i.id));
  const orphans = [...finalProd, ...finalDist].filter((l) => !ids.has(l.order_item_id)).length;
  const dataset: Dataset = {
    meta: {
      pabrik: "PPB Pasuruan", kode_pabrik: "2F", minggu_ke: WEEK, tahun: YEAR, week_start: WEEK_DATES[0], week_end: WEEK_DATES[6],
      as_of: AS_OF, generated_at: NOW, sources: opts.sources ?? [],
    },
    orders: orders.map((o) => ({ ...o })) as Dataset["orders"],
    order_items: items.map((i) => {
      const clean = { ...i } as unknown as Row;
      delete clean._dDays;
      return clean;
    }) as unknown as Dataset["order_items"],
    production_logs: finalProd, distribution_logs: finalDist, stock_titipan: finalTit,
    inventory_items: [], inventory_transactions: [], audit_logs: [], sync_logs: [],
    proyek_berjalan: proyekBerjalan as unknown as Dataset["proyek_berjalan"],
  };
  return { dataset, report: [...report], extra: { orphans } };
}
