import "server-only";
import { google } from "googleapis";
import { buildMonitoringTables, buildProyekTable, buildTitipanTable, cellValue, type Cell, type Table } from "../reports";
import type { Dataset } from "../types";

export const sheetsCredentials = () => ({
  email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "",
  key: (process.env.GOOGLE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
});
export const sheetsConfigured = () => {
  const c = sheetsCredentials();
  return Boolean(c.email && c.key);
};

const toSheetCell = (c: Cell): string | number => {
  if (c && typeof c === "object") return `=${c.f}`;
  return c === null || c === undefined ? "" : c;
};

/**
 * Only the 6 official master monitoring sheets:
 * PRACETAK, TP KOTAK, TP.BULAT, TL.2026, LAPORAN STOCK TITIPAN, PROYEK BERJALAN.
 * (No individual `DIST ...` daily sheets; P-2 & Distribusi logs automatically update
 * Realisasi Produksi, Realisasi Distribusi, and Stock Aktif inside these 6 sheets.)
 */
export function buildSyncTables(data: Dataset, weekStart: string): Table[] {
  const end = new Date(weekStart + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 6);
  return [
    ...buildMonitoringTables(data, weekStart),
    buildTitipanTable(data, end.toISOString().slice(0, 10)),
    buildProyekTable(data, weekStart),
  ];
}

export interface SyncResult {
  status: "SUCCESS" | "FAILED" | "DRY_RUN";
  sheets: string[];
  rows: number;
  message: string;
  preview: { name: string; rows: (string | number | null)[][] }[];
}

export async function pushToGoogleSheets(data: Dataset, weekStart: string, spreadsheetId: string): Promise<SyncResult> {
  const tables = buildSyncTables(data, weekStart);
  const rows = tables.reduce((a, t) => a + t.rows.length, 0);
  const preview = tables.map((t) => ({ name: t.name, rows: t.rows.slice(0, 14).map((r) => r.map(cellValue)) }));
  const sheetsNames = tables.map((t) => t.name);
  if (!sheetsConfigured() || !spreadsheetId) {
    const why = !sheetsConfigured() ? "kredensial Service Account belum diisi" : "Spreadsheet ID belum diisi";
    return {
      status: "DRY_RUN", sheets: sheetsNames, rows, preview,
      message: `Mode dry-run (${why}). ${tables.length} master sheet / ${rows} baris siap dikirim.`,
    };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });
    const meta = await api.spreadsheets.get({ spreadsheetId, fields: "sheets.properties(sheetId,title)" });
    const existing = (meta.data.sheets ?? []).map((s) => ({
      id: s.properties?.sheetId,
      title: s.properties?.title ?? "",
    }));
    const haveTitles = new Set(existing.map((s) => s.title));
    const missing = tables.filter((t) => !haveTitles.has(t.name));

    // 1. Create any missing master sheets first so the workbook always retains >= 1 sheet
    if (missing.length) {
      await api.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: missing.map((t) => ({ addSheet: { properties: { title: t.name } } })) },
      });
    }

    // 2. Delete legacy `Sheet1` and any old `DIST ...` daily sheets
    const toDelete = existing.filter(
      (s) => typeof s.id === "number" && (s.title === "Sheet1" || s.title.startsWith("DIST ")),
    );
    if (toDelete.length) {
      await api.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: toDelete.map((s) => ({ deleteSheet: { sheetId: s.id as number } })),
        },
      });
    }

    // 3. Clear & write the 6 master monitoring sheets
    for (const t of tables) {
      await api.spreadsheets.values.clear({ spreadsheetId, range: `'${t.name}'` });
      await api.spreadsheets.values.update({
        spreadsheetId, range: `'${t.name}'!A1`, valueInputOption: "USER_ENTERED",
        requestBody: { values: t.rows.map((r) => r.map(toSheetCell)) },
      });
    }
    const cleanedNote = toDelete.length ? ` (${toDelete.length} sheet lama/DIST dihapus)` : "";
    return {
      status: "SUCCESS",
      sheets: sheetsNames,
      rows,
      preview: [],
      message: `${tables.length} master sheet / ${rows} baris tersinkron ke Google Sheets${cleanedNote}.`,
    };
  } catch (e) {
    return { status: "FAILED", sheets: [], rows: 0, preview: [], message: e instanceof Error ? e.message : "Gagal menyinkronkan Google Sheets" };
  }
}

export async function checkSheetsHealth(spreadsheetId: string): Promise<{ ok: boolean; title?: string; message: string }> {
  if (!sheetsConfigured()) return { ok: false, message: "Kredensial Service Account belum diisi (mode dry-run)." };
  if (!spreadsheetId) return { ok: false, message: "Spreadsheet ID belum diisi." };
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });
    const meta = await api.spreadsheets.get({ spreadsheetId, fields: "properties.title" });
    return { ok: true, title: meta.data.properties?.title ?? undefined, message: "Terhubung" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Gagal terhubung" };
  }
}
