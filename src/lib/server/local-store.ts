import "server-only";
import fs from "node:fs";
import path from "node:path";
import seedJson from "@/data/wika-pasuruan-seed.json";
import type { Dataset, Settings } from "../types";
import type { Change, State } from "../mutations";

export const seedDataset = (): Dataset => JSON.parse(JSON.stringify(seedJson)) as Dataset;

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
    return { data: parsed.data, settings: { ...defaultSettings(), ...parsed.settings } };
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

/** Persistent local JSON store, seeded with the REAL parsed WIKA Pasuruan data on first run. */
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
