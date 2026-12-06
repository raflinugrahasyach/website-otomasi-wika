import "server-only";
import { google } from "googleapis";
import { buildDistribusiTables, buildMonitoringTables, buildProyekTable, buildTitipanTable, cellValue, type Cell, type Table } from "../reports";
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

export function buildSyncTables(data: Dataset, weekStart: string): Table[] {
  const end = new Date(weekStart + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 6);
  return [
    ...buildMonitoringTables(data, weekStart),
    buildTitipanTable(data, end.toISOString().slice(0, 10)),
    buildProyekTable(data, weekStart),
    ...buildDistribusiTables(data, weekStart).map((t) => ({ ...t, name: `DIST ${t.name}` })),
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
      message: `Mode dry-run (${why}). ${tables.length} sheet / ${rows} baris siap dikirim.`,
    };
  }
  try {
    const { email, key } = sheetsCredentials();
    const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    const api = google.sheets({ version: "v4", auth });
    const meta = await api.spreadsheets.get({ spreadsheetId, fields: "sheets.properties.title" });
    const have = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title));
    const missing = tables.filter((t) => !have.has(t.name));
    if (missing.length) {
      await api.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: missing.map((t) => ({ addSheet: { properties: { title: t.name } } })) },
      });
    }
    for (const t of tables) {
      await api.spreadsheets.values.clear({ spreadsheetId, range: `'${t.name}'` });
      await api.spreadsheets.values.update({
        spreadsheetId, range: `'${t.name}'!A1`, valueInputOption: "USER_ENTERED",
        requestBody: { values: t.rows.map((r) => r.map(toSheetCell)) },
      });
    }
    return { status: "SUCCESS", sheets: sheetsNames, rows, preview: [], message: `${tables.length} sheet / ${rows} baris tersinkron ke Google Sheets.` };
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
