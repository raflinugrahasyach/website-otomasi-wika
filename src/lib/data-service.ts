import "server-only";
import type { Dataset, Mutation, Snapshot } from "./types";
import { addSyncLog, applyMutation, type State } from "./mutations";
import { localStore, seedDataset } from "./server/local-store";
import { supabaseConfigured, supabaseStore } from "./server/supabase-store";
import { pushToGoogleSheets, sheetsConfigured, type SyncResult } from "./server/sheets-sync";
import { computeItemSaldoAkhir, syncMatgisExternal } from "./server/matgis-sync";
import { weekOf } from "./wika";

/**
 * Data Access Layer.
 *  - NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY set → live Supabase PostgreSQL
 *  - otherwise → persistent local JSON store seeded with real Plant 2F & MATGIS data
 */
const store = () => (supabaseConfigured() ? supabaseStore : localStore);

const SHEETS_TRIGGER_OPS = new Set<Mutation["op"]>([
  "createOrder",
  "updateOrder",
  "deleteOrder",
  "addProductionLogs",
  "updateProductionLog",
  "setProductionStatus",
  "deleteProductionLogs",
  "addDistributionLogs",
  "updateDistributionLog",
  "deleteDistributionLogs",
  "addStockTitipan",
  "updateStockTitipan",
  "deleteStockTitipan",
  "mergeDataset",
]);

export async function loadState(): Promise<State> {
  return store().load();
}

export async function getSnapshot(): Promise<Snapshot> {
  const s = store();
  const state = await s.load();
  return {
    ...state.data,
    settings: state.settings,
    backend: s.name,
    sheets: { configured: sheetsConfigured(), spreadsheet_id: state.settings.spreadsheet_id || null },
  };
}

export async function mutate(m: Mutation): Promise<Snapshot> {
  const s = store();
  const state = await s.load();
  if (m.op === "resetDemo" && s.name !== "local") throw new Error("Reset demo hanya tersedia pada mode penyimpanan lokal.");
  const { state: next, changes } = applyMutation(state, m, seedDataset);
  await s.save(next, changes);
  if (SHEETS_TRIGGER_OPS.has(m.op) && next.settings.auto_sync) scheduleAutoSync();

  // Non-blocking sync to Opname Pasuruan Spreadsheet & Material Strategis Apps Script
  if (m.op === "addInventoryTransaction" || m.op === "updateInventoryTransaction") {
    const tx =
      m.op === "addInventoryTransaction"
        ? next.data.inventory_transactions[0]
        : next.data.inventory_transactions.find((t) => t.id === m.id);
    if (tx) {
      const item = next.data.inventory_items.find((i) => i.id === tx.item_id);
      if (item && item.kategori === "MATERIAL") {
        const saldoAkhir = computeItemSaldoAkhir(next.data, item.id);
        const type = tx.pemakaian > 0 && tx.pendatangan === 0 ? "pemakaian" : "pendatangan";
        void syncMatgisExternal({ type, item, tx, saldoAkhir }).catch(() => undefined);
      }
    }
  }

  return getSnapshot();
}

/** Week used by sync/export when none is given: week of the most recent log. */
export function latestWeekStart(data: Dataset): string {
  let latest = data.meta?.week_start ?? "2026-11-19";
  for (const l of data.production_logs) if (l.tanggal > latest) latest = l.tanggal;
  for (const l of data.distribution_logs) if (l.tanggal > latest) latest = l.tanggal;
  return weekOf(latest).start;
}

export async function runSheetsSync(weekStart?: string, trigger: "manual" | "auto" = "manual"): Promise<SyncResult> {
  const s = store();
  const state = await s.load();
  const ws = weekStart ?? latestWeekStart(state.data);
  const res = await pushToGoogleSheets(state.data, ws, state.settings.spreadsheet_id || process.env.GOOGLE_SPREADSHEET_ID || "");
  const fresh = await s.load();
  const { state: next, changes } = addSyncLog(fresh, {
    target: "GOOGLE_SHEETS", status: res.status, sheets_updated: res.sheets, rows_synced: res.rows,
    message: `${trigger === "auto" ? "[Auto] " : "[Manual] "}${res.message}`,
  });
  await s.save(next, changes);
  return res;
}

export async function logExport(sheets: string[], rows: number, label: string) {
  const s = store();
  const fresh = await s.load();
  const { state: next, changes } = addSyncLog(fresh, { target: "EXCEL_EXPORT", status: "SUCCESS", sheets_updated: sheets, rows_synced: rows, message: label });
  await s.save(next, changes);
}

/* debounced auto-sync after mutations */
const g = globalThis as unknown as { __wikaSyncTimer?: ReturnType<typeof setTimeout> };
function scheduleAutoSync() {
  if (g.__wikaSyncTimer) clearTimeout(g.__wikaSyncTimer);
  g.__wikaSyncTimer = setTimeout(() => {
    runSheetsSync(undefined, "auto").catch(() => undefined);
  }, 2500);
}
