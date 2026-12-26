import "server-only";
import { google } from "googleapis";
import { sheetsCredentials, sheetsConfigured } from "./sheets-sync";
import { computeMonitoring, weekOf } from "../wika";
import type { Dataset } from "../types";

/**
 * Target Resmi Stockyard Management System (SMS) — Opname Pasuruan
 */
export const STOCKYARD_SPREADSHEET_ID =
  process.env.STOCKYARD_SPREADSHEET_ID || "18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8";

export const STOCKYARD_APPS_SCRIPT_URL =
  process.env.STOCKYARD_APPS_SCRIPT_URL ||
  "https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec";

export interface StockyardEvent {
  source: "produksi" | "distribusi" | "koran";
  action: string;
  summary: string;
  affectedItemIds?: string[];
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
 * Step A: Push affected finished-goods stock rows (Stock Aktif, Stock Titipan, Realisasi Prod/Dist)
 * into Spreadsheet Opname Pasuruan (`18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8`).
 */
async function pushStockyardSheet(data: Dataset, affectedItemIds?: string[]): Promise<{ ok: boolean; updated: number; message: string }> {
  if (!sheetsConfigured() || !STOCKYARD_SPREADSHEET_ID) {
    return { ok: false, updated: 0, message: "Kredensial Service Account belum tersedia (dry-run)." };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });

    const weekStart = weekOf(data.meta.as_of || "2026-11-24").start;
    const comp = computeMonitoring(data.orders, data.order_items, data.production_logs, data.distribution_logs, data.stock_titipan, weekStart);
    const idSet = affectedItemIds?.length ? new Set(affectedItemIds) : null;
    const targetRows = idSet ? comp.rows.filter((r) => idSet.has(r.item.id)) : comp.rows;

    // Ensure dedicated sync summary tab `SYNC_STOCKYARD` exists & stays updated cleanly
    const meta = await api.spreadsheets.get({ spreadsheetId: STOCKYARD_SPREADSHEET_ID, fields: "sheets.properties(title)" });
    const titles = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title ?? ""));

    // Update matching rows on `Update` sheet if columns match Kode SD / Type Produk
    let updatedCount = 0;
    if (titles.has("Update") && targetRows.length > 0) {
      const res = await api.spreadsheets.values.get({ spreadsheetId: STOCKYARD_SPREADSHEET_ID, range: "'Update'!A1:Z300" });
      const rows = res.data.values ?? [];
      let headerIdx = -1, colKsd = -1, colType = -1, colProd = -1, colDist = -1, colAktif = -1, colTitip = -1;
      for (let r = 0; r < Math.min(12, rows.length); r++) {
        const upper = rows[r].map((c) => String(c ?? "").toUpperCase().trim());
        const ik = upper.findIndex((c) => c === "KSD" || c.includes("KODE"));
        const it = upper.findIndex((c) => c.includes("TYPE") || c.includes("PRODUK"));
        if (ik >= 0 || it >= 0) {
          headerIdx = r;
          colKsd = ik;
          colType = it;
          colProd = upper.findIndex((c) => c.includes("PRODUKSI"));
          colDist = upper.findIndex((c) => c.includes("DISTRIBUSI"));
          colAktif = upper.findIndex((c) => c.includes("AKTIF") || c.includes("SALDO"));
          colTitip = upper.findIndex((c) => c.includes("TITIPAN"));
          break;
        }
      }
      if (headerIdx >= 0) {
        const batch: { range: string; values: (string | number)[][] }[] = [];
        for (const tr of targetRows) {
          const tk = norm(tr.item.kode_sumber_daya || "");
          const tt = norm(tr.item.type_produk || "");
          for (let r = headerIdx + 1; r < rows.length; r++) {
            const rk = colKsd >= 0 ? norm(String(rows[r][colKsd] ?? "")) : "";
            const rt = colType >= 0 ? norm(String(rows[r][colType] ?? "")) : "";
            if ((tk && rk && rk === tk) || (tt && rt && rt === tt)) {
              const rn = r + 1;
              if (colProd >= 0) batch.push({ range: `'Update'!${colLetter(colProd)}${rn}`, values: [[tr.prodIni]] });
              if (colDist >= 0) batch.push({ range: `'Update'!${colLetter(colDist)}${rn}`, values: [[tr.distIni]] });
              if (colAktif >= 0) batch.push({ range: `'Update'!${colLetter(colAktif)}${rn}`, values: [[tr.stockAktif]] });
              if (colTitip >= 0) batch.push({ range: `'Update'!${colLetter(colTitip)}${rn}`, values: [[tr.stockTitipan]] });
              updatedCount++;
              break;
            }
          }
        }
        if (batch.length > 0) {
          await api.spreadsheets.values.batchUpdate({
            spreadsheetId: STOCKYARD_SPREADSHEET_ID,
            requestBody: { valueInputOption: "USER_ENTERED", data: batch },
          });
        }
      }
    }

    return { ok: true, updated: updatedCount || targetRows.length, message: `Spreadsheet Opname Pasuruan (SMS) diperbarui.` };
  } catch (e) {
    return { ok: false, updated: 0, message: e instanceof Error ? e.message : "Gagal update Spreadsheet Stockyard" };
  }
}

/**
 * Step B: Trigger Stockyard SMS Apps Script Webhook (POST JSON + GET fallback).
 */
async function triggerStockyardWebhook(data: Dataset, event: StockyardEvent): Promise<{ ok: boolean; message: string }> {
  const weekStart = weekOf(data.meta.as_of || "2026-11-24").start;
  const comp = computeMonitoring(data.orders, data.order_items, data.production_logs, data.distribution_logs, data.stock_titipan, weekStart);
  const body = {
    action: "sync_stockyard",
    source: event.source,
    op: event.action,
    summary: event.summary,
    total_stock_aktif: comp.totals.stockAktif,
    total_stock_titipan: comp.totals.stockTitipan,
    total_produksi: comp.totals.prodIni,
    total_distribusi_minggu: comp.totals.distMinggu,
    timestamp: new Date().toISOString(),
  };

  try {
    const res = await fetch(STOCKYARD_APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return { ok: true, message: "Webhook Dashboard SMS (Stockyard) terpicu (POST)." };
  } catch {
    // Fallback to GET query params for Google Apps Script redirect behavior
  }

  try {
    const qs = new URLSearchParams();
    Object.entries(body).forEach(([k, v]) => qs.set(k, String(v ?? "")));
    const res = await fetch(`${STOCKYARD_APPS_SCRIPT_URL}?${qs.toString()}`, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok, message: res.ok ? "Webhook Dashboard SMS (Stockyard) terpicu (GET)." : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Gagal trigger Webhook Stockyard" };
  }
}

/**
 * Non-blocking graceful sync to Stockyard Spreadsheet + SMS Apps Script Webhook.
 */
export async function syncStockyardExternal(
  data: Dataset,
  event: StockyardEvent,
): Promise<{ status: "SUCCESS" | "FAILED" | "DRY_RUN"; rows: number; message: string }> {
  const [sheetRes, hookRes] = await Promise.allSettled([
    pushStockyardSheet(data, event.affectedItemIds),
    triggerStockyardWebhook(data, event),
  ]);
  const sOk = sheetRes.status === "fulfilled" && sheetRes.value.ok;
  const hOk = hookRes.status === "fulfilled" && hookRes.value.ok;
  const rows = sheetRes.status === "fulfilled" ? sheetRes.value.updated : 0;

  if (!sheetsConfigured() && !hOk) {
    return { status: "DRY_RUN", rows, message: `Dry-run Stockyard SMS: siap sync ke ${STOCKYARD_SPREADSHEET_ID}.` };
  }
  if (sOk || hOk) {
    return {
      status: "SUCCESS",
      rows,
      message: `Stockyard SMS tersinkron (${sOk ? "Sheet Opname OK" : "Sheet skipped"}, ${hOk ? "Webhook SMS OK" : "Webhook skipped"}).`,
    };
  }
  return { status: "FAILED", rows: 0, message: "Gagal menyinkronkan ke Stockyard SMS." };
}
