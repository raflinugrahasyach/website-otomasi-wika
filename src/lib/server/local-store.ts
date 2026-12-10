import "server-only";
import fs from "node:fs";
import path from "node:path";
import seedJson from "@/data/wika-pasuruan-seed.json";
import type { Dataset, Settings } from "../types";
import type { Change, State } from "../mutations";

export const seedDataset = (): Dataset => {
  const parsed = JSON.parse(JSON.stringify(seedJson)) as Partial<Dataset>;
  return {
    meta: parsed.meta!,
    orders: parsed.orders ?? [],
    order_items: parsed.order_items ?? [],
    production_logs: parsed.production_logs ?? [],
    distribution_logs: parsed.distribution_logs ?? [],
    stock_titipan: parsed.stock_titipan ?? [],
    inventory_items: parsed.inventory_items ?? [],
    inventory_transactions: parsed.inventory_transactions ?? [],
    audit_logs: parsed.audit_logs ?? [],
    sync_logs: parsed.sync_logs ?? [],
    proyek_berjalan: parsed.proyek_berjalan ?? [],
  };
};

export const defaultSettings = (): Settings => ({
  auto_sync: true,
  spreadsheet_id: process.env.GOOGLE_SPREADSHEET_ID ?? "",
});

const FILE = process.env.VERCEL
  ? path.join("/tmp", "wika-store.json")
  : path.join(process.cwd(), ".data", "wika-store.json");
const g = globalThis as unknown as { __wikaState?: State };

function readFromDisk(): State | null {
  try {
    if (!fs.existsSync(FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf8")) as State;
    if (!parsed?.data?.orders) return null;
    const seed = seedDataset();
    const data: Dataset = {
      ...parsed.data,
      inventory_items: parsed.data.inventory_items?.length ? parsed.data.inventory_items : seed.inventory_items,
      inventory_transactions: parsed.data.inventory_transactions?.length ? parsed.data.inventory_transactions : seed.inventory_transactions,
      audit_logs: parsed.data.audit_logs ?? [],
      sync_logs: parsed.data.sync_logs ?? [],
    };
    return { data, settings: { ...defaultSettings(), ...parsed.settings } };
  } catch {
    return null;
  }
}

function writeToDisk(state: State) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(state));
    fs.renameSync(tmp, FILE);
  } catch {
    // Fallback to in-memory state if filesystem is read-only
  }
}

/** Persistent local JSON store, seeded with real parsed Plant 2F & MATGIS data on first run. */
export const localStore = {
  name: "local" as const,
  async load(): Promise<State> {
    if (!g.__wikaState) {
      g.__wikaState = readFromDisk() ?? { data: seedDataset(), settings: defaultSettings() };
      if (!fs.existsSync(FILE)) writeToDisk(g.__wikaState);
    }
    return g.__wikaState;
  },
  async save(next: State, _changes: Change[]): Promise<void> {
    g.__wikaState = next;
    writeToDisk(next);
  },
};
