import "server-only";
import { google } from "googleapis";
import { sheetsCredentials, sheetsConfigured } from "./sheets-sync";
import type { Dataset, InventoryItem, InventoryTransaction } from "../types";

export const MATGIS_SPREADSHEET_ID =
  process.env.MATGIS_SPREADSHEET_ID || "18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8";

export const MATGIS_APPS_SCRIPT_URL =
  process.env.MATGIS_APPS_SCRIPT_URL ||
  "https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec";

export interface MatgisSyncPayload {
  type: "pendatangan" | "pemakaian";
  item: InventoryItem;
  tx: InventoryTransaction;
  saldoAkhir: number;
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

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
 * Step A: Update Google Sheet Opname Pasuruan (18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8)
 * - Sheet `Update`: matches row by KSD or Nama Material, updates PENDATANGAN, PEMAKAIAN PER HARI, SALDO AKHIR, Rupiah, HarSat.
 * - Sheet `database`: appends a daily usage log row when type === "pemakaian".
 */
async function syncMatgisGoogleSheet(payload: MatgisSyncPayload): Promise<{ ok: boolean; message: string }> {
  if (!sheetsConfigured() || !MATGIS_SPREADSHEET_ID) {
    return { ok: false, message: "Kredensial Service Account Google belum tersedia" };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });

    // Read sheet `Update` to locate columns & matching material row
    const res = await api.spreadsheets.values.get({
      spreadsheetId: MATGIS_SPREADSHEET_ID,
      range: "'Update'!A1:Z200",
    });
    const rows = res.data.values ?? [];
    if (rows.length > 0) {
      // Find header row containing KSD or MATERIAL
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
            matchRow = r + 1; // 1-based sheet row
            break;
          }
        }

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

        if (matchRow > 0) {
          const updates: { range: string; values: (string | number)[][] }[] = [];
          if (payload.type === "pendatangan" && colPend >= 0) {
            updates.push({ range: `'Update'!${colLetter(colPend)}${matchRow}`, values: [[payload.tx.pendatangan]] });
          }
          if (payload.type === "pemakaian" && colPem >= 0) {
            updates.push({ range: `'Update'!${colLetter(colPem)}${matchRow}`, values: [[payload.tx.pemakaian]] });
          }
          if (colSaldo >= 0) {
            updates.push({ range: `'Update'!${colLetter(colSaldo)}${matchRow}`, values: [[payload.saldoAkhir]] });
          }
          if (payload.tx.total_rupiah && colRp >= 0) {
            updates.push({ range: `'Update'!${colLetter(colRp)}${matchRow}`, values: [[payload.tx.total_rupiah]] });
          }
          if (payload.tx.harga_satuan && colHarsat >= 0) {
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

    // Append daily usage log row into `database` sheet
    if (payload.type === "pemakaian") {
      await api.spreadsheets.values.append({
        spreadsheetId: MATGIS_SPREADSHEET_ID,
        range: "'database'!A:H",
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [[
            payload.tx.tanggal,
            payload.item.kode_sd,
            payload.item.nama_item,
            payload.item.satuan,
            payload.tx.pemakaian,
            payload.tx.jalur_pemakaian ?? "",
            payload.tx.keterangan ?? "",
            payload.saldoAkhir,
          ]],
        },
      }).catch(() => undefined);
    }

    return { ok: true, message: "Sheet Opname Pasuruan diperbarui" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Gagal update Sheet Opname" };
  }
}

/**
 * Step B: Trigger Apps Script Dashboard Opname Pasuruan (POST JSON + GET query fallback).
 */
async function triggerMatgisAppsScript(payload: MatgisSyncPayload): Promise<{ ok: boolean; message: string }> {
  const body = {
    action: "update_matgis",
    type: payload.type,
    ksd: payload.item.kode_sd,
    material: payload.item.nama_item,
    satuan: payload.item.satuan,
    pendatangan: payload.tx.pendatangan,
    pemakaian: payload.tx.pemakaian,
    total_rupiah: payload.tx.total_rupiah ?? 0,
    harga_satuan: payload.tx.harga_satuan ?? payload.item.harga_satuan ?? 0,
    saldo_akhir: payload.saldoAkhir,
    jalur: payload.tx.jalur_pemakaian ?? "",
    tanggal: payload.tx.tanggal,
    keterangan: payload.tx.keterangan ?? "",
  };

  try {
    const res = await fetch(MATGIS_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return { ok: true, message: "Apps Script Material Strategis terpicu (POST)" };
  } catch {
    // fallback to GET query params for Google Apps Script web app redirects
  }

  try {
    const qs = new URLSearchParams();
    Object.entries(body).forEach(([k, v]) => qs.set(k, String(v ?? "")));
    const res = await fetch(`${MATGIS_APPS_SCRIPT_URL}?${qs.toString()}`, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok, message: res.ok ? "Apps Script Material Strategis terpicu (GET)" : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Gagal trigger Apps Script" };
  }
}

/**
 * Non-blocking graceful sync to Spreadsheet Opname Pasuruan + Material Strategis Apps Script.
 */
export async function syncMatgisExternal(payload: MatgisSyncPayload): Promise<{ sheetOk: boolean; scriptOk: boolean }> {
  const [sheetRes, scriptRes] = await Promise.allSettled([
    syncMatgisGoogleSheet(payload),
    triggerMatgisAppsScript(payload),
  ]);
  return {
    sheetOk: sheetRes.status === "fulfilled" && sheetRes.value.ok,
    scriptOk: scriptRes.status === "fulfilled" && scriptRes.value.ok,
  };
}
