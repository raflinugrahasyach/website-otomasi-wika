import { weekOf } from "./wika";
import type {
  Dataset, DistributionLog, Mutation, Order, OrderItem, ProductionLog, Settings, StockTitipan, SyncLog,
} from "./types";

export interface State { data: Dataset; settings: Settings }
export type TableName = "orders" | "order_items" | "production_logs" | "distribution_logs" | "stock_titipan" | "sync_logs";
export type Change =
  | { table: TableName; type: "upsert"; rows: Record<string, unknown>[] }
  | { table: TableName; type: "delete"; ids: string[] }
  | { table: "settings"; type: "upsert"; rows: Record<string, unknown>[] };

const uid = () => globalThis.crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const normKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function addSyncLog(state: State, log: Omit<SyncLog, "id" | "synced_at">): { state: State; changes: Change[] } {
  const row: SyncLog = { id: uid(), synced_at: nowIso(), ...log };
  const sync_logs = [row, ...state.data.sync_logs].slice(0, 200);
  return { state: { ...state, data: { ...state.data, sync_logs } }, changes: [{ table: "sync_logs", type: "upsert", rows: [row as unknown as Record<string, unknown>] }] };
}

/** Pure reducer: returns the next state plus the minimal change set (for Supabase persistence). */
export function applyMutation(state: State, m: Mutation, seed?: () => Dataset): { state: State; changes: Change[] } {
  const d = state.data;
  const changes: Change[] = [];
  const next = (patch: Partial<Dataset>): State => ({ ...state, data: { ...d, ...patch } });

  switch (m.op) {
    case "createOrder": {
      const t = nowIso();
      const order: Order = { id: uid(), created_at: t, updated_at: t, ...m.order };
      const items: OrderItem[] = m.items.map((i) => ({ ...i, id: uid(), order_id: order.id, created_at: t }));
      changes.push({ table: "orders", type: "upsert", rows: [order as never] }, { table: "order_items", type: "upsert", rows: items as never });
      return { state: next({ orders: [order, ...d.orders], order_items: [...items, ...d.order_items] }), changes };
    }
    case "deleteOrder": {
      const itemIds = new Set(d.order_items.filter((i) => i.order_id === m.id).map((i) => i.id));
      changes.push({ table: "orders", type: "delete", ids: [m.id] });
      return {
        state: next({
          orders: d.orders.filter((o) => o.id !== m.id),
          order_items: d.order_items.filter((i) => i.order_id !== m.id),
          production_logs: d.production_logs.filter((l) => !itemIds.has(l.order_item_id)),
          distribution_logs: d.distribution_logs.filter((l) => !itemIds.has(l.order_item_id)),
          stock_titipan: d.stock_titipan.filter((l) => !itemIds.has(l.order_item_id)),
        }),
        changes,
      };
    }
    case "addProductionLogs": {
      const t = nowIso();
      const rows: ProductionLog[] = m.logs.map((l) => {
        const w = weekOf(l.tanggal);
        const ra = Math.max(0, Math.round(l.ra_rencana || 0));
        const ri = Math.max(0, Math.round(l.ri_realisasi || 0));
        return { ...l, id: uid(), created_at: t, minggu_ke: w.minggu, tahun: w.tahun, ra_rencana: ra, ri_realisasi: ri, selisih: ri - ra };
      });
      changes.push({ table: "production_logs", type: "upsert", rows: rows as never });
      return { state: next({ production_logs: [...d.production_logs, ...rows] }), changes };
    }
    case "setProductionStatus": {
      const t = nowIso();
      const upd: ProductionLog[] = [];
      const logs = d.production_logs.map((l) => {
        if (l.tanggal !== m.tanggal || l.jalur !== m.jalur) return l;
        const n: ProductionLog = { ...l, status_approval: m.status };
        if (m.status === "DIPERIKSA") { n.nama_pemeriksa = m.nama || l.nama_pemeriksa || "Ass. Kasi Prod"; n.diperiksa_at = t; n.approved_at = null; n.nama_mengetahui = null; }
        if (m.status === "DISETUJUI") { n.nama_mengetahui = m.nama || l.nama_mengetahui || "Kasi Produksi"; n.approved_at = t; }
        if (m.status === "DRAFT") { n.approved_at = null; n.diperiksa_at = null; n.nama_pemeriksa = null; n.nama_mengetahui = null; }
        upd.push(n);
        return n;
      });
      changes.push({ table: "production_logs", type: "upsert", rows: upd as never });
      return { state: next({ production_logs: logs }), changes };
    }
    case "deleteProductionLogs": {
      const ids = new Set(m.ids);
      changes.push({ table: "production_logs", type: "delete", ids: m.ids });
      return { state: next({ production_logs: d.production_logs.filter((l) => !ids.has(l.id)) }), changes };
    }
    case "addDistributionLogs": {
      const t = nowIso();
      const rows: DistributionLog[] = m.logs
        .filter((l) => l.qty_batang > 0)
        .map((l) => {
          const w = weekOf(l.tanggal);
          return { ...l, id: uid(), created_at: t, minggu_ke: w.minggu, tahun: w.tahun, qty_batang: Math.round(l.qty_batang) };
        });
      changes.push({ table: "distribution_logs", type: "upsert", rows: rows as never });
      return { state: next({ distribution_logs: [...d.distribution_logs, ...rows] }), changes };
    }
    case "deleteDistributionLogs": {
      const ids = new Set(m.ids);
      changes.push({ table: "distribution_logs", type: "delete", ids: m.ids });
      return { state: next({ distribution_logs: d.distribution_logs.filter((l) => !ids.has(l.id)) }), changes };
    }
    case "addStockTitipan": {
      const t = nowIso();
      const rows: StockTitipan[] = m.records.map((r) => ({ ...r, id: uid(), created_at: t }));
      changes.push({ table: "stock_titipan", type: "upsert", rows: rows as never });
      return { state: next({ stock_titipan: [...d.stock_titipan, ...rows] }), changes };
    }
    case "mergeDataset": {
      // Idempotent merge used by "Import Excel": skips orders / items / logs that already exist.
      const inc = m.dataset;
      const orderKey = (o: Order) => `${normKey(o.no_npp)}|${normKey(o.no_spprb)}`;
      const existingOrders = new Map(d.orders.map((o) => [orderKey(o), o]));
      const idMap = new Map<string, string>(); // incoming order id → existing/new id
      const newOrders: Order[] = [];
      for (const o of inc.orders ?? []) {
        const ex = existingOrders.get(orderKey(o));
        if (ex) idMap.set(o.id, ex.id);
        else { newOrders.push(o); idMap.set(o.id, o.id); existingOrders.set(orderKey(o), o); }
      }
      const orderById = new Map([...d.orders, ...newOrders].map((o) => [o.id, o]));
      const itemKey = (i: OrderItem, oid: string) => `${oid}|${normKey(i.type_produk)}|${normKey(i.kode_sumber_daya)}`;
      const existingItems = new Map(d.order_items.map((i) => [itemKey(i, i.order_id), i]));
      const itemIdMap = new Map<string, string>();
      const newItems: OrderItem[] = [];
      for (const i of inc.order_items ?? []) {
        const oid = idMap.get(i.order_id) ?? i.order_id;
        if (!orderById.has(oid)) continue;
        const ex = existingItems.get(itemKey(i, oid));
        if (ex) itemIdMap.set(i.id, ex.id);
        else { const n = { ...i, order_id: oid }; newItems.push(n); itemIdMap.set(i.id, n.id); existingItems.set(itemKey(n, oid), n); }
      }
      const existingDist = new Set(d.distribution_logs.map((l) => `${l.tanggal}|${l.order_item_id}|${l.jenis_stok}|${l.nomor_rit}|${l.qty_batang}`));
      const newDist: DistributionLog[] = [];
      for (const l of inc.distribution_logs ?? []) {
        const iid = itemIdMap.get(l.order_item_id);
        if (!iid) continue;
        const k = `${l.tanggal}|${iid}|${l.jenis_stok}|${l.nomor_rit}|${l.qty_batang}`;
        if (existingDist.has(k)) continue;
        existingDist.add(k);
        newDist.push({ ...l, id: uid(), order_item_id: iid });
      }
      const existingProd = new Set(d.production_logs.map((l) => `${l.tanggal}|${l.order_item_id}|${l.jalur}|${l.ri_realisasi}`));
      const newProd: ProductionLog[] = [];
      for (const l of inc.production_logs ?? []) {
        const iid = itemIdMap.get(l.order_item_id);
        if (!iid) continue;
        const k = `${l.tanggal}|${iid}|${l.jalur}|${l.ri_realisasi}`;
        if (existingProd.has(k)) continue;
        existingProd.add(k);
        newProd.push({ ...l, id: uid(), order_item_id: iid });
      }
      const existingBat = new Set(d.stock_titipan.map((t) => `${t.order_item_id}|${t.nomor_bat}`));
      const newBat: StockTitipan[] = [];
      for (const t of inc.stock_titipan ?? []) {
        const iid = itemIdMap.get(t.order_item_id);
        if (!iid || existingBat.has(`${iid}|${t.nomor_bat}`)) continue;
        newBat.push({ ...t, id: uid(), order_item_id: iid });
      }
      changes.push(
        { table: "orders", type: "upsert", rows: newOrders as never }, { table: "order_items", type: "upsert", rows: newItems as never },
        { table: "production_logs", type: "upsert", rows: newProd as never }, { table: "distribution_logs", type: "upsert", rows: newDist as never },
        { table: "stock_titipan", type: "upsert", rows: newBat as never },
      );
      return {
        state: next({
          orders: [...newOrders, ...d.orders], order_items: [...newItems, ...d.order_items],
          production_logs: [...d.production_logs, ...newProd], distribution_logs: [...d.distribution_logs, ...newDist],
          stock_titipan: [...d.stock_titipan, ...newBat],
        }),
        changes,
      };
    }
    case "updateSettings": {
      const settings = { ...state.settings, ...m.settings };
      changes.push({ table: "settings", type: "upsert", rows: [{ id: 1, ...settings }] });
      return { state: { ...state, settings }, changes };
    }
    case "resetDemo": {
      if (!seed) return { state, changes };
      return { state: { ...state, data: seed() }, changes: [] };
    }
  }
}
