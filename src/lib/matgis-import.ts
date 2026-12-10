import ExcelJS from "exceljs";
import { createHash } from "node:crypto";
import type { InventoryItem, InventoryTransaction } from "./types";

const NOW = "2026-11-24T08:00:00.000Z";
const DEFAULT_DATE = "2026-11-24";

const uuid = (key: string) => {
  const h = createHash("sha1").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

function rawVal(c: ExcelJS.Cell): unknown {
  let v: unknown = c.value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as Record<string, unknown>;
    if ("result" in o) v = o.result;
    else if (Array.isArray(o.richText)) v = (o.richText as { text: string }[]).map((t) => t.text).join("");
    else if ("text" in o) v = o.text;
    else if ("error" in o) v = null;
    else v = null;
  }
  if (v && typeof v === "object" && !(v instanceof Date)) v = null;
  if (typeof v === "string" && /^#(REF|DIV\/0|N\/A|VALUE|NAME|NUM)/i.test(v)) return null;
  return v ?? null;
}

function cleanNum(c: ExcelJS.Cell): number {
  const v = rawVal(c);
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  if (Math.abs(v) < 1e-6) return 0;
  return Math.round(v * 1000) / 1000;
}

function cleanNullableNum(c: ExcelJS.Cell): number | null {
  const v = rawVal(c);
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (Math.abs(v) < 1e-6) return null;
  return Math.round(v * 100) / 100;
}

function cleanStr(c: ExcelJS.Cell): string {
  const v = rawVal(c);
  if (v === null || v === undefined) return "";
  if (typeof v === "number" && Number.isFinite(v)) return String(Math.round(v));
  return String(v).replace(/\s+/g, " ").trim();
}

/**
 * Parses MATGIS (Material Strategis) workbook (`Update` sheet).
 * Columns in `Update`:
 *   A (1): KSD
 *   B (2): MATERIAL
 *   C (3): SAT
 *   D (4): VOLUME LALU
 *   E (5): PENDATANGAN
 *   F (6): PEMAKAIAN PER HARI
 *   G (7): SALDO AKHIR
 *   H (8): HARI / UMUR PEMAKAIAN
 *   I (9): Rupiah (Harga Satuan)
 */
export function parseMatgisWorkbook(
  wb: ExcelJS.Workbook,
  tanggal: string = DEFAULT_DATE,
): { items: InventoryItem[]; transactions: InventoryTransaction[]; count: number } {
  const ws = wb.getWorksheet("Update") ?? wb.worksheets.find((w) => /update/i.test(w.name));
  if (!ws) return { items: [], transactions: [], count: 0 };

  const items: InventoryItem[] = [];
  const transactions: InventoryTransaction[] = [];
  const seen = new Set<string>();

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const nama = cleanStr(row.getCell(2));
    if (!nama || /^total/i.test(nama) || /^material$/i.test(nama)) continue;

    const ksd = cleanStr(row.getCell(1)) || "-";
    const satuan = cleanStr(row.getCell(3)) || "Kg";
    let volLalu = cleanNum(row.getCell(4));
    if (volLalu < 0 && Math.abs(volLalu) < 0.01) volLalu = 0;
    const pendatangan = Math.max(0, cleanNum(row.getCell(5)));
    const pemakaian = Math.max(0, cleanNum(row.getCell(6)));
    const hargaSatuan = cleanNullableNum(row.getCell(9));

    // Guard duplicate rows in sheet
    const dedupKey = `${ksd}|${nama.toUpperCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const id = uuid(`inv|MATERIAL|${ksd}|${nama.toUpperCase()}`);
    items.push({
      id,
      kategori: "MATERIAL",
      kode_sd: ksd,
      nama_item: nama,
      satuan,
      stok_awal: Math.max(0, volLalu),
      harga_satuan: hargaSatuan,
      created_at: NOW,
      updated_at: NOW,
    });

    if (pendatangan > 0 || pemakaian > 0) {
      transactions.push({
        id: uuid(`invtx|${id}|${tanggal}`),
        item_id: id,
        tanggal,
        pendatangan,
        pemakaian,
        jalur_pemakaian: "Produksi Plant 2F",
        keterangan: "Data harian MATGIS (Update)",
        created_at: NOW,
      });
    }
  }

  return { items, transactions, count: items.length };
}

/** Realistic starter items & sample daily movements for SUKU_CADANG and BBM. */
export function buildStarterNonMaterialInventory(tanggal: string = DEFAULT_DATE): {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
} {
  const specs: {
    kategori: "SUKU_CADANG" | "BBM";
    kode_sd: string;
    nama_item: string;
    satuan: string;
    stok_awal: number;
    harga_satuan: number;
    pendatangan: number;
    pemakaian: number;
    jalur: string;
    ket: string;
  }[] = [
    // SUKU CADANG
    { kategori: "SUKU_CADANG", kode_sd: "SC-6310", nama_item: "Bearing 6310 SKF (Spinning Machine)", satuan: "Pcs", stok_awal: 24, harga_satuan: 285000, pendatangan: 6, pemakaian: 2, jalur: "Jalur 1", ket: "Penggantian rutin roller spinning" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-VB72", nama_item: "V-Belt B-72 Mitsuboshi", satuan: "Pcs", stok_awal: 18, harga_satuan: 92000, pendatangan: 0, pemakaian: 4, jalur: "Jalur 2", ket: "Penggantian belt motor penggerak" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-SHJ1", nama_item: "Seal Hidrolik Jack Stressing 150T", satuan: "Set", stok_awal: 8, harga_satuan: 460000, pendatangan: 2, pemakaian: 2, jalur: "Jalur 3", ket: "Perawatan berkala jack stressing" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-BM16", nama_item: "Baut Moulding M16 x 60 HTB 8.8", satuan: "Bh", stok_awal: 320, harga_satuan: 8500, pendatangan: 100, pemakaian: 45, jalur: "Jalur 4", ket: "Pengencangan cetakan TP & Pracetak" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-KL26", nama_item: "Kawat Las RB-26 3.2 mm (Kobe Steel)", satuan: "Kg", stok_awal: 45, harga_satuan: 44000, pendatangan: 20, pemakaian: 15, jalur: "Workshop", ket: "Perbaikan cetakan & rak curing" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-OH68", nama_item: "Oli Hidrolik ISO VG 68", satuan: "Liter", stok_awal: 180, harga_satuan: 48500, pendatangan: 0, pemakaian: 25, jalur: "Workshop", ket: "Top-up tangki hidrolik batching plant" },
    { kategori: "SUKU_CADANG", kode_sd: "SC-FL04", nama_item: "Filter Solar Racor R90P (Crane / Loader)", satuan: "Pcs", stok_awal: 6, harga_satuan: 215000, pendatangan: 0, pemakaian: 2, jalur: "Workshop", ket: "Servis berkala wheel loader" },
    // BBM
    { kategori: "BBM", kode_sd: "BBM-HSD", nama_item: "Solar Industri HSD / B35", satuan: "Liter", stok_awal: 4850, harga_satuan: 15200, pendatangan: 2000, pemakaian: 1450, jalur: "Workshop", ket: "Genset, boiler curing, gantry & loader" },
    { kategori: "BBM", kode_sd: "BBM-PTL", nama_item: "Pertalite Operasional Plant", satuan: "Liter", stok_awal: 240, harga_satuan: 10000, pendatangan: 100, pemakaian: 45, jalur: "Proyek", ket: "Kendaraan operasional & patroli yard" },
    { kategori: "BBM", kode_sd: "BBM-O15", nama_item: "Oli Mesin Diesel SAE 15W-40", satuan: "Liter", stok_awal: 165, harga_satuan: 56000, pendatangan: 0, pemakaian: 38, jalur: "Workshop", ket: "Ganti oli forklift & crane yard" },
    { kategori: "BBM", kode_sd: "BBM-GRS", nama_item: "Grease Industrial NLGI-2 (High Temp)", satuan: "Kg", stok_awal: 68, harga_satuan: 64000, pendatangan: 20, pemakaian: 12, jalur: "Jalur 1", ket: "Pelumasan bearing & roda gantry crane" },
  ];

  const items: InventoryItem[] = [];
  const transactions: InventoryTransaction[] = [];

  for (const s of specs) {
    const id = uuid(`inv|${s.kategori}|${s.kode_sd}`);
    items.push({
      id,
      kategori: s.kategori,
      kode_sd: s.kode_sd,
      nama_item: s.nama_item,
      satuan: s.satuan,
      stok_awal: s.stok_awal,
      harga_satuan: s.harga_satuan,
      created_at: NOW,
      updated_at: NOW,
    });
    transactions.push({
      id: uuid(`invtx|${id}|${tanggal}`),
      item_id: id,
      tanggal,
      pendatangan: s.pendatangan,
      pemakaian: s.pemakaian,
      jalur_pemakaian: s.jalur,
      keterangan: s.ket,
      created_at: NOW,
    });
  }

  return { items, transactions };
}
