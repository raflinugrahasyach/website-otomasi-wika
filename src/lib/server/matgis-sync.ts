import "server-only";
import { google } from "googleapis";
import { sheetsCredentials, sheetsConfigured } from "./sheets-sync";
import type { Dataset, InventoryItem, InventoryTransaction } from "../types";

/**
 * Target Google Spreadsheet untuk Website Material Strategis
 * (https://material-strategis-wika-pasuruan.vercel.app/)
 */
export const MATGIS_SPREADSHEET_ID =
  process.env.MATGIS_SPREADSHEET_ID || "186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw";

export interface MatgisSyncPayload {
  type: "pendatangan" | "pemakaian" | "hapus";
  item: InventoryItem;
  tx?: InventoryTransaction;
  saldoAkhir: number;
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

const colLetter = (idx: number) => {
  let n = idx + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

/**
 * Compute current Saldo Akhir for an inventory item from the full dataset.
 */
export function computeItemSaldoAkhir(data: Dataset, itemId: string): number {
  const item = data.inventory_items.find((i) => i.id === itemId);
  if (!item) return 0;
  let net = 0;
  for (const tx of data.inventory_transactions) {
    if (tx.item_id === itemId) {
      net += (tx.pendatangan || 0) - (tx.pemakaian || 0);
    }
  }
  return Math.max(0, Math.round(((item.stok_awal || 0) + net) * 1000) / 1000);
}

/**
 * Update Google Sheet Material Strategis (`186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw`)
 * - Sheet `Update`: matches row by KSD or Nama Material, updates PENDATANGAN, PEMAKAIAN PER HARI, SALDO AKHIR, Rupiah, HarSat.
 * - Sheet `database`: appends daily log row when available.
 */
export async function syncMatgisExternal(payload: MatgisSyncPayload): Promise<{ ok: boolean; message: string }> {
  if (!sheetsConfigured() || !MATGIS_SPREADSHEET_ID) {
    return { ok: false, message: "Kredensial Service Account Google belum tersedia (dry-run)." };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });

    const res = await api.spreadsheets.values.get({
      spreadsheetId: MATGIS_SPREADSHEET_ID,
      range: "'Update'!A1:Z250",
    });
    const rows = res.data.values ?? [];
    if (rows.length > 0) {
      let headerIdx = -1;
      let colKsd = -1, colNama = -1, colPend = -1, colPem = -1, colSaldo = -1, colRp = -1, colHarsat = -1;
      for (let r = 0; r < Math.min(12, rows.length); r++) {
        const upper = rows[r].map((c) => String(c ?? "").toUpperCase().trim());
        const idxKsd = upper.findIndex((c) => c === "KSD" || c.includes("KODE"));
        const idxNama = upper.findIndex((c) => c.includes("MATERIAL") || c.includes("URAIAN") || c.includes("NAMA"));
        if (idxKsd >= 0 || idxNama >= 0) {
          headerIdx = r;
          colKsd = idxKsd;
          colNama = idxNama;
          colPend = upper.findIndex((c) => c.includes("PENDATANGAN"));
          colPem = upper.findIndex((c) => c.includes("PEMAKAIAN"));
          colSaldo = upper.findIndex((c) => c.includes("SALDO AKHIR") || c === "SALDO");
          colRp = upper.findIndex((c) => c.includes("RUPIAH") || c === "RP");
          colHarsat = upper.findIndex((c) => c.includes("HARSAT") || c.includes("HARGA SATUAN"));
          break;
        }
      }

      if (headerIdx >= 0) {
        const targetKsd = norm(payload.item.kode_sd || "");
        const targetNama = norm(payload.item.nama_item || "");
        let matchRow = -1;
        for (let r = headerIdx + 1; r < rows.length; r++) {
          const rk = colKsd >= 0 ? norm(String(rows[r][colKsd] ?? "")) : "";
          const rn = colNama >= 0 ? norm(String(rows[r][colNama] ?? "")) : "";
          if ((targetKsd && rk && rk === targetKsd) || (targetNama && rn && rn === targetNama)) {
            matchRow = r + 1;
            break;
          }
        }

        if (matchRow > 0) {
          const updates: { range: string; values: (string | number)[][] }[] = [];
          if (payload.type === "pendatangan" && payload.tx && colPend >= 0) {
            updates.push({ range: `'Update'!${colLetter(colPend)}${matchRow}`, values: [[payload.tx.pendatangan]] });
          }
          if (payload.type === "pemakaian" && payload.tx && colPem >= 0) {
            updates.push({ range: `'Update'!${colLetter(colPem)}${matchRow}`, values: [[payload.tx.pemakaian]] });
          }
          if (colSaldo >= 0) {
            updates.push({ range: `'Update'!${colLetter(colSaldo)}${matchRow}`, values: [[payload.saldoAkhir]] });
          }
          if (payload.tx?.total_rupiah && colRp >= 0) {
            updates.push({ range: `'Update'!${colLetter(colRp)}${matchRow}`, values: [[payload.tx.total_rupiah]] });
          }
          if (payload.tx?.harga_satuan && colHarsat >= 0) {
            updates.push({ range: `'Update'!${colLetter(colHarsat)}${matchRow}`, values: [[payload.tx.harga_satuan]] });
          }
          if (updates.length > 0) {
            await api.spreadsheets.values.batchUpdate({
              spreadsheetId: MATGIS_SPREADSHEET_ID,
              requestBody: { valueInputOption: "USER_ENTERED", data: updates },
            });
          }
        }
      }
    }

    if (payload.tx && (payload.type === "pemakaian" || payload.type === "pendatangan")) {
      await api.spreadsheets.values.append({
        spreadsheetId: MATGIS_SPREADSHEET_ID,
        range: "'database'!A:I",
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [[
            payload.tx.tanggal,
            payload.type.toUpperCase(),
            payload.item.kode_sd,
            payload.item.nama_item,
            payload.item.satuan,
            payload.tx.pendatangan,
            payload.tx.pemakaian,
            payload.tx.jalur_pemakaian ?? "",
            payload.saldoAkhir,
          ]],
        },
      }).catch(() => undefined);
    }

    return { ok: true, message: `Material ${payload.item.nama_item} tersinkron ke Spreadsheet Material Strategis.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Gagal sinkronisasi Material Strategis" };
  }
}

/**
 * Full manual sync of all MATERIAL balances to Spreadsheet Material Strategis (`186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw`).
 */
export async function syncAllMatgis(data: Dataset): Promise<{ status: "SUCCESS" | "FAILED" | "DRY_RUN"; rows: number; message: string }> {
  const mats = (data.inventory_items ?? []).filter((i) => i.kategori === "MATERIAL");
  if (!sheetsConfigured()) {
    return { status: "DRY_RUN", rows: mats.length, message: `Dry-run Material Strategis: ${mats.length} material siap disinkronkan ke ${MATGIS_SPREADSHEET_ID}.` };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });

    const res = await api.spreadsheets.values.get({ spreadsheetId: MATGIS_SPREADSHEET_ID, range: "'Update'!A1:Z250" });
    const rows = res.data.values ?? [];
    let updated = 0;
    if (rows.length > 0) {
      let headerIdx = -1, colKsd = -1, colNama = -1, colSaldo = -1;
      for (let r = 0; r < Math.min(12, rows.length); r++) {
        const upper = rows[r].map((c) => String(c ?? "").toUpperCase().trim());
        const ik = upper.findIndex((c) => c === "KSD" || c.includes("KODE"));
        const inama = upper.findIndex((c) => c.includes("MATERIAL") || c.includes("URAIAN") || c.includes("NAMA"));
        if (ik >= 0 || inama >= 0) {
          headerIdx = r;
          colKsd = ik;
          colNama = inama;
          colSaldo = upper.findIndex((c) => c.includes("SALDO AKHIR") || c === "SALDO");
          break;
        }
      }
      if (headerIdx >= 0 && colSaldo >= 0) {
        const batch: { range: string; values: number[][] }[] = [];
        for (const it of mats) {
          const tk = norm(it.kode_sd || "");
          const tn = norm(it.nama_item || "");
          for (let r = headerIdx + 1; r < rows.length; r++) {
            const rk = colKsd >= 0 ? norm(String(rows[r][colKsd] ?? "")) : "";
            const rn = colNama >= 0 ? norm(String(rows[r][colNama] ?? "")) : "";
            if ((tk && rk && rk === tk) || (tn && rn && rn === tn)) {
              batch.push({ range: `'Update'!${colLetter(colSaldo)}${r + 1}`, values: [[computeItemSaldoAkhir(data, it.id)]] });
              updated++;
              break;
            }
          }
        }
        if (batch.length > 0) {
          await api.spreadsheets.values.batchUpdate({
            spreadsheetId: MATGIS_SPREADSHEET_ID,
            requestBody: { valueInputOption: "USER_ENTERED", data: batch },
          });
        }
      }
    }
    return { status: "SUCCESS", rows: updated, message: `Material Strategis tersinkron (${updated} baris diperbarui pada sheet Update).` };
  } catch (e) {
    return { status: "FAILED", rows: 0, message: e instanceof Error ? e.message : "Gagal sinkronisasi Material Strategis" };
  }
}
