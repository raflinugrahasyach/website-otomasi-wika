import { weekOf } from "./wika";
import type {
  AuditAksi, AuditLog, Dataset, DistributionLog, InventoryItem, InventoryTransaction, Mutation, Order, OrderItem, ProductionLog, Settings, StockTitipan, SyncLog,
} from "./types";

export interface State { data: Dataset; settings: Settings }
export type TableName =
  | "orders"
  | "order_items"
  | "production_logs"
  | "distribution_logs"
  | "stock_titipan"
  | "inventory_items"
  | "inventory_transactions"
  | "audit_logs"
  | "sync_logs";

export type Change =
  | { table: TableName; type: "upsert"; rows: Record<string, unknown>[] }
  | { table: TableName; type: "delete"; ids: string[] }
  | { table: "settings"; type: "upsert"; rows: Record<string, unknown>[] };

const uid = () => globalThis.crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const normKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function addSyncLog(state: State, log: Omit<SyncLog, "id" | "synced_at">): { state: State; changes: Change[] } {
  const row: SyncLog = { id: uid(), synced_at: nowIso(), ...log };
  const sync_logs = [row, ...(state.data.sync_logs ?? [])].slice(0, 200);
  return { state: { ...state, data: { ...state.data, sync_logs } }, changes: [{ table: "sync_logs", type: "upsert", rows: [row as unknown as Record<string, unknown>] }] };
}

/** Pure reducer: returns the next state plus the minimal change set (for Supabase persistence). */
export function applyMutation(state: State, m: Mutation, seed?: () => Dataset): { state: State; changes: Change[] } {
  const d: Dataset = {
    ...state.data,
    inventory_items: state.data.inventory_items ?? [],
    inventory_transactions: state.data.inventory_transactions ?? [],
    audit_logs: state.data.audit_logs ?? [],
    sync_logs: state.data.sync_logs ?? [],
  };
  const changes: Change[] = [];

  const withAudit = (patch: Partial<Dataset>, modul?: string, aksi?: AuditAksi, ringkasan?: string): State => {
    let audit_logs = d.audit_logs;
    if (modul && aksi && ringkasan) {
      const entry: AuditLog = { id: uid(), modul, aksi, ringkasan, created_at: nowIso() };
      audit_logs = [entry, ...d.audit_logs].slice(0, 300);
      changes.push({ table: "audit_logs", type: "upsert", rows: [entry as unknown as Record<string, unknown>] });
    }
    return { ...state, data: { ...d, ...patch, audit_logs } };
  };

  switch (m.op) {
    case "createOrder": {
      const t = nowIso();
      const order: Order = { id: uid(), created_at: t, updated_at: t, ...m.order };
      const items: OrderItem[] = m.items.map((i) => ({ ...i, id: uid(), order_id: order.id, created_at: t }));
      changes.push({ table: "orders", type: "upsert", rows: [order as never] }, { table: "order_items", type: "upsert", rows: items as never });
      return {
        state: withAudit(
          { orders: [order, ...d.orders], order_items: [...items, ...d.order_items] },
          "KORAN / SPPrB",
          "CREATE",
          `Pesanan baru ${order.no_spprb || order.no_npp} (${order.pelanggan}) dengan ${items.length} item`,
        ),
        changes,
      };
    }

    case "updateOrder": {
      const existing = d.orders.find((o) => o.id === m.id);
      if (!existing) return { state, changes };
      const t = nowIso();
      const updatedOrder: Order = { ...existing, ...m.order, id: existing.id, updated_at: t };
      const orders = d.orders.map((o) => (o.id === m.id ? updatedOrder : o));
      changes.push({ table: "orders", type: "upsert", rows: [updatedOrder as never] });

      let order_items = d.order_items;
      if (m.items) {
        const prevItems = d.order_items.filter((i) => i.order_id === m.id);
        const prevById = new Map(prevItems.map((i) => [i.id, i]));
        const nextOrderItems: OrderItem[] = [];
        const keptIds = new Set<string>();
        for (const row of m.items) {
          if (row.id && prevById.has(row.id)) {
            const orig = prevById.get(row.id)!;
            const upd: OrderItem = {
              ...orig,
              kode_sumber_daya: row.kode_sumber_daya.trim() || "-",
              type_produk: row.type_produk.trim(),
              qty_spprb: Math.max(0, Math.round(row.qty_spprb || 0)),
              prod_sd_minggu_lalu: row.prod_sd_minggu_lalu !== undefined ? Math.max(0, Math.round(row.prod_sd_minggu_lalu)) : orig.prod_sd_minggu_lalu,
              dist_sd_minggu_lalu: row.dist_sd_minggu_lalu !== undefined ? Math.max(0, Math.round(row.dist_sd_minggu_lalu)) : orig.dist_sd_minggu_lalu,
              harga_satuan: row.harga_satuan !== undefined ? row.harga_satuan : orig.harga_satuan,
            };
            nextOrderItems.push(upd);
            keptIds.add(upd.id);
          } else if (row.type_produk.trim()) {
            const created: OrderItem = {
              id: uid(),
              order_id: m.id,
              kode_sumber_daya: row.kode_sumber_daya.trim() || "-",
              type_produk: row.type_produk.trim(),
              qty_spprb: Math.max(0, Math.round(row.qty_spprb || 0)),
              prod_sd_minggu_lalu: Math.max(0, Math.round(row.prod_sd_minggu_lalu ?? 0)),
              dist_sd_minggu_lalu: Math.max(0, Math.round(row.dist_sd_minggu_lalu ?? 0)),
              volume_m3_per_unit: null,
              harga_satuan: row.harga_satuan ?? null,
              created_at: t,
            };
            nextOrderItems.push(created);
            keptIds.add(created.id);
          }
        }
        const deletedIds = prevItems.filter((i) => !keptIds.has(i.id)).map((i) => i.id);
        if (nextOrderItems.length) changes.push({ table: "order_items", type: "upsert", rows: nextOrderItems as never });
        if (deletedIds.length) changes.push({ table: "order_items", type: "delete", ids: deletedIds });
        const delSet = new Set(deletedIds);
        order_items = [
          ...d.order_items.filter((i) => i.order_id !== m.id),
          ...nextOrderItems,
        ];
        const production_logs = d.production_logs.filter((l) => !delSet.has(l.order_item_id));
        const distribution_logs = d.distribution_logs.filter((l) => !delSet.has(l.order_item_id));
        const stock_titipan = d.stock_titipan.filter((s) => !delSet.has(s.order_item_id));
        return {
          state: withAudit(
            { orders, order_items, production_logs, distribution_logs, stock_titipan },
            "KORAN / SPPrB",
            "UPDATE",
            `Perbarui pesanan ${updatedOrder.no_spprb || updatedOrder.no_npp} (${updatedOrder.pelanggan})`,
          ),
          changes,
        };
      }

      return {
        state: withAudit(
          { orders },
          "KORAN / SPPrB",
          "UPDATE",
          `Perbarui pesanan ${updatedOrder.no_spprb || updatedOrder.no_npp} (${updatedOrder.pelanggan})`,
        ),
        changes,
      };
    }

    case "deleteOrder": {
      const target = d.orders.find((o) => o.id === m.id);
      const itemIds = new Set(d.order_items.filter((i) => i.order_id === m.id).map((i) => i.id));
      changes.push({ table: "orders", type: "delete", ids: [m.id] });
      return {
        state: withAudit(
          {
            orders: d.orders.filter((o) => o.id !== m.id),
            order_items: d.order_items.filter((i) => i.order_id !== m.id),
            production_logs: d.production_logs.filter((l) => !itemIds.has(l.order_item_id)),
            distribution_logs: d.distribution_logs.filter((l) => !itemIds.has(l.order_item_id)),
            stock_titipan: d.stock_titipan.filter((l) => !itemIds.has(l.order_item_id)),
          },
          "KORAN / SPPrB",
          "DELETE",
          `Hapus pesanan ${target?.no_spprb || target?.no_npp || m.id}`,
        ),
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
      const first = rows[0];
      return {
        state: withAudit(
          { production_logs: [...d.production_logs, ...rows] },
          "Produksi P2 & BA",
          "CREATE",
          `Input ${rows.length} baris produksi Jalur ${first?.jalur ?? "-"} (${first?.tanggal ?? "-"})`,
        ),
        changes,
      };
    }

    case "updateProductionLog": {
      const existing = d.production_logs.find((l) => l.id === m.id);
      if (!existing) return { state, changes };
      const nextTanggal = m.patch.tanggal ?? existing.tanggal;
      const w = weekOf(nextTanggal);
      const ra = Math.max(0, Math.round(m.patch.ra_rencana ?? existing.ra_rencana));
      const ri = Math.max(0, Math.round(m.patch.ri_realisasi ?? existing.ri_realisasi));
      const updated: ProductionLog = {
        ...existing,
        ...m.patch,
        tanggal: nextTanggal,
        minggu_ke: w.minggu,
        tahun: w.tahun,
        ra_rencana: ra,
        ri_realisasi: ri,
        selisih: ri - ra,
      };
      changes.push({ table: "production_logs", type: "upsert", rows: [updated as never] });
      return {
        state: withAudit(
          { production_logs: d.production_logs.map((l) => (l.id === m.id ? updated : l)) },
          "Produksi P2 & BA",
          "UPDATE",
          `Ubah log produksi Jalur ${updated.jalur} (${updated.tanggal}): Ra ${ra}, Ri ${ri}`,
        ),
        changes,
      };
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
      return {
        state: withAudit(
          { production_logs: logs },
          "Produksi P2 & BA",
          "UPDATE",
          `Status Jalur ${m.jalur} (${m.tanggal}) diubah menjadi ${m.status}`,
        ),
        changes,
      };
    }

    case "deleteProductionLogs": {
      const ids = new Set(m.ids);
      changes.push({ table: "production_logs", type: "delete", ids: m.ids });
      return {
        state: withAudit(
          { production_logs: d.production_logs.filter((l) => !ids.has(l.id)) },
          "Produksi P2 & BA",
          "DELETE",
          `Hapus ${m.ids.length} baris log produksi`,
        ),
        changes,
      };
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
      const totalBtg = rows.reduce((a, r) => a + r.qty_batang, 0);
      return {
        state: withAudit(
          { distribution_logs: [...d.distribution_logs, ...rows] },
          "Distribusi & Rit",
          "CREATE",
          `Input ${rows.length} rit (${totalBtg} btg) tanggal ${rows[0]?.tanggal ?? "-"}`,
        ),
        changes,
      };
    }

    case "updateDistributionLog": {
      const existing = d.distribution_logs.find((l) => l.id === m.id);
      if (!existing) return { state, changes };
      const nextTanggal = m.patch.tanggal ?? existing.tanggal;
      const w = weekOf(nextTanggal);
      const qty = Math.max(1, Math.round(m.patch.qty_batang ?? existing.qty_batang));
      const updated: DistributionLog = {
        ...existing,
        ...m.patch,
        tanggal: nextTanggal,
        minggu_ke: w.minggu,
        tahun: w.tahun,
        qty_batang: qty,
        nomor_rit: Math.max(1, Math.min(30, Math.round(m.patch.nomor_rit ?? existing.nomor_rit))),
      };
      changes.push({ table: "distribution_logs", type: "upsert", rows: [updated as never] });
      return {
        state: withAudit(
          { distribution_logs: d.distribution_logs.map((l) => (l.id === m.id ? updated : l)) },
          "Distribusi & Rit",
          "UPDATE",
          `Ubah Rit #${updated.nomor_rit} (${updated.tanggal}): ${updated.qty_batang} btg (${updated.jenis_stok})`,
        ),
        changes,
      };
    }

    case "deleteDistributionLogs": {
      const ids = new Set(m.ids);
      changes.push({ table: "distribution_logs", type: "delete", ids: m.ids });
      return {
        state: withAudit(
          { distribution_logs: d.distribution_logs.filter((l) => !ids.has(l.id)) },
          "Distribusi & Rit",
          "DELETE",
          `Hapus ${m.ids.length} log ritase distribusi`,
        ),
        changes,
      };
    }

    case "addStockTitipan": {
      const t = nowIso();
      const rows: StockTitipan[] = m.records.map((r) => ({ ...r, id: uid(), created_at: t }));
      changes.push({ table: "stock_titipan", type: "upsert", rows: rows as never });
      return {
        state: withAudit(
          { stock_titipan: [...d.stock_titipan, ...rows] },
          "KORAN / Titipan",
          "CREATE",
          `Catat Stock Titipan BAT ${rows[0]?.nomor_bat ?? "-"} (${rows[0]?.qty_awal ?? 0} btg)`,
        ),
        changes,
      };
    }

    case "updateStockTitipan": {
      const existing = d.stock_titipan.find((s) => s.id === m.id);
      if (!existing) return { state, changes };
      const updated: StockTitipan = {
        ...existing,
        ...m.patch,
        qty_awal: Math.max(0, Math.round(m.patch.qty_awal ?? existing.qty_awal)),
      };
      changes.push({ table: "stock_titipan", type: "upsert", rows: [updated as never] });
      return {
        state: withAudit(
          { stock_titipan: d.stock_titipan.map((s) => (s.id === m.id ? updated : s)) },
          "KORAN / Titipan",
          "UPDATE",
          `Ubah Stock Titipan BAT ${updated.nomor_bat} (Qty Awal: ${updated.qty_awal})`,
        ),
        changes,
      };
    }

    case "deleteStockTitipan": {
      const ids = new Set(m.ids);
      changes.push({ table: "stock_titipan", type: "delete", ids: m.ids });
      return {
        state: withAudit(
          { stock_titipan: d.stock_titipan.filter((s) => !ids.has(s.id)) },
          "KORAN / Titipan",
          "DELETE",
          `Hapus ${m.ids.length} catatan Stock Titipan (BAT)`,
        ),
        changes,
      };
    }

    case "createInventoryItem": {
      const t = nowIso();
      const defaultMin = m.item.kategori === "MATERIAL"
        ? (m.item.satuan.toUpperCase() === "KG" ? 50000 : 50)
        : 0;
      const item: InventoryItem = {
        id: uid(),
        created_at: t,
        updated_at: t,
        ...m.item,
        stok_awal: Math.max(0, Number(m.item.stok_awal) || 0),
        stok_minimal: m.item.stok_minimal !== undefined && m.item.stok_minimal !== null
          ? Math.max(0, Number(m.item.stok_minimal) || 0)
          : defaultMin,
      };
      changes.push({ table: "inventory_items", type: "upsert", rows: [item as never] });
      return {
        state: withAudit(
          { inventory_items: [...d.inventory_items, item] },
          `Penerimaan / ${item.kategori}`,
          "CREATE",
          `Tambah item ${item.nama_item} (${item.kode_sd}) stok awal ${item.stok_awal} ${item.satuan}`,
        ),
        changes,
      };
    }

    case "updateInventoryItem": {
      const existing = d.inventory_items.find((i) => i.id === m.id);
      if (!existing) return { state, changes };
      const updated: InventoryItem = {
        ...existing,
        ...m.patch,
        stok_awal: m.patch.stok_awal !== undefined ? Math.max(0, Number(m.patch.stok_awal) || 0) : existing.stok_awal,
        stok_minimal: m.patch.stok_minimal !== undefined
          ? (m.patch.stok_minimal === null ? null : Math.max(0, Number(m.patch.stok_minimal) || 0))
          : existing.stok_minimal,
        updated_at: nowIso(),
      };
      changes.push({ table: "inventory_items", type: "upsert", rows: [updated as never] });
      return {
        state: withAudit(
          { inventory_items: d.inventory_items.map((i) => (i.id === m.id ? updated : i)) },
          `Penerimaan / ${updated.kategori}`,
          "UPDATE",
          `Ubah item ${updated.nama_item} (${updated.kode_sd})`,
        ),
        changes,
      };
    }

    case "deleteInventoryItem": {
      const existing = d.inventory_items.find((i) => i.id === m.id);
      changes.push({ table: "inventory_items", type: "delete", ids: [m.id] });
      return {
        state: withAudit(
          {
            inventory_items: d.inventory_items.filter((i) => i.id !== m.id),
            inventory_transactions: d.inventory_transactions.filter((tx) => tx.item_id !== m.id),
          },
          `Penerimaan / ${existing?.kategori ?? "INVENTORY"}`,
          "DELETE",
          `Hapus item ${existing?.nama_item ?? m.id}`,
        ),
        changes,
      };
    }

    case "addInventoryTransaction": {
      const t = nowIso();
      const tx: InventoryTransaction = {
        id: uid(),
        created_at: t,
        ...m.tx,
        pendatangan: Math.max(0, Number(m.tx.pendatangan) || 0),
        pemakaian: Math.max(0, Number(m.tx.pemakaian) || 0),
      };
      const item = d.inventory_items.find((i) => i.id === tx.item_id);
      changes.push({ table: "inventory_transactions", type: "upsert", rows: [tx as never] });
      return {
        state: withAudit(
          { inventory_transactions: [tx, ...d.inventory_transactions] },
          `Penerimaan / ${item?.kategori ?? "INVENTORY"}`,
          "CREATE",
          `Catat ${item?.nama_item ?? tx.item_id} (${tx.tanggal}): +${tx.pendatangan} / -${tx.pemakaian} ${item?.satuan ?? ""}`.trim(),
        ),
        changes,
      };
    }

    case "updateInventoryTransaction": {
      const existing = d.inventory_transactions.find((tx) => tx.id === m.id);
      if (!existing) return { state, changes };
      const updated: InventoryTransaction = {
        ...existing,
        ...m.patch,
        pendatangan: m.patch.pendatangan !== undefined ? Math.max(0, Number(m.patch.pendatangan) || 0) : existing.pendatangan,
        pemakaian: m.patch.pemakaian !== undefined ? Math.max(0, Number(m.patch.pemakaian) || 0) : existing.pemakaian,
      };
      const item = d.inventory_items.find((i) => i.id === updated.item_id);
      changes.push({ table: "inventory_transactions", type: "upsert", rows: [updated as never] });
      return {
        state: withAudit(
          { inventory_transactions: d.inventory_transactions.map((tx) => (tx.id === m.id ? updated : tx)) },
          `Penerimaan / ${item?.kategori ?? "INVENTORY"}`,
          "UPDATE",
          `Ubah transaksi ${item?.nama_item ?? updated.item_id} (${updated.tanggal}): +${updated.pendatangan} / -${updated.pemakaian}`,
        ),
        changes,
      };
    }

    case "deleteInventoryTransaction": {
      const existing = d.inventory_transactions.find((tx) => tx.id === m.id);
      const item = existing ? d.inventory_items.find((i) => i.id === existing.item_id) : undefined;
      changes.push({ table: "inventory_transactions", type: "delete", ids: [m.id] });
      return {
        state: withAudit(
          { inventory_transactions: d.inventory_transactions.filter((tx) => tx.id !== m.id) },
          `Penerimaan / ${item?.kategori ?? "INVENTORY"}`,
          "DELETE",
          `Hapus transaksi ${item?.nama_item ?? m.id} (${existing?.tanggal ?? "-"})`,
        ),
        changes,
      };
    }

    case "mergeInventory": {
      const upsert = m.mode === "upsert";
      const keyOf = (i: InventoryItem) => `${i.kategori}|${normKey(i.kode_sd)}|${normKey(i.nama_item)}`;
      const existingByKey = new Map(d.inventory_items.map((i) => [keyOf(i), i]));
      const idMap = new Map<string, string>();
      const upsertedItems: InventoryItem[] = [];
      const nextItemsMap = new Map(d.inventory_items.map((i) => [i.id, i]));
      const t = nowIso();

      for (const inc of m.items) {
        const ex = existingByKey.get(keyOf(inc));
        if (ex) {
          idMap.set(inc.id, ex.id);
          if (upsert) {
            const upd: InventoryItem = {
              ...ex,
              satuan: inc.satuan || ex.satuan,
              stok_awal: inc.stok_awal,
              harga_satuan: inc.harga_satuan ?? ex.harga_satuan,
              updated_at: t,
            };
            nextItemsMap.set(ex.id, upd);
            upsertedItems.push(upd);
          }
        } else {
          idMap.set(inc.id, inc.id);
          nextItemsMap.set(inc.id, inc);
          existingByKey.set(keyOf(inc), inc);
          upsertedItems.push(inc);
        }
      }

      const txKey = (tx: InventoryTransaction, iid: string) => `${iid}|${tx.tanggal}`;
      const existingTxByKey = new Map(d.inventory_transactions.map((tx) => [txKey(tx, tx.item_id), tx]));
      const nextTxMap = new Map(d.inventory_transactions.map((tx) => [tx.id, tx]));
      const upsertedTx: InventoryTransaction[] = [];

      for (const tx of m.transactions) {
        const iid = idMap.get(tx.item_id) ?? tx.item_id;
        if (!nextItemsMap.has(iid)) continue;
        const ex = existingTxByKey.get(txKey(tx, iid));
        if (ex) {
          if (upsert) {
            const upd: InventoryTransaction = {
              ...ex,
              pendatangan: tx.pendatangan,
              pemakaian: tx.pemakaian,
              jalur_pemakaian: tx.jalur_pemakaian ?? ex.jalur_pemakaian,
              keterangan: tx.keterangan ?? ex.keterangan,
            };
            nextTxMap.set(ex.id, upd);
            upsertedTx.push(upd);
          }
        } else {
          const created: InventoryTransaction = { ...tx, id: uid(), item_id: iid };
          nextTxMap.set(created.id, created);
          existingTxByKey.set(txKey(created, iid), created);
          upsertedTx.push(created);
        }
      }

      if (upsertedItems.length) changes.push({ table: "inventory_items", type: "upsert", rows: upsertedItems as never });
      if (upsertedTx.length) changes.push({ table: "inventory_transactions", type: "upsert", rows: upsertedTx as never });

      return {
        state: withAudit(
          { inventory_items: Array.from(nextItemsMap.values()), inventory_transactions: Array.from(nextTxMap.values()) },
          "Import MATGIS",
          upsert ? "UPDATE" : "CREATE",
          `Import MATGIS (${upsert ? "Upsert" : "Append"}): ${upsertedItems.length} item & ${upsertedTx.length} transaksi diperbarui`,
        ),
        changes,
      };
    }

    case "mergeDataset": {
      const upsert = m.mode === "upsert";
      const inc = m.dataset;
      const t = nowIso();
      const orderKey = (o: Order) => `${normKey(o.no_npp)}|${normKey(o.no_spprb)}`;
      const existingOrders = new Map(d.orders.map((o) => [orderKey(o), o]));
      const nextOrdersMap = new Map(d.orders.map((o) => [o.id, o]));
      const idMap = new Map<string, string>();
      const upsertedOrders: Order[] = [];

      for (const o of inc.orders ?? []) {
        const ex = existingOrders.get(orderKey(o));
        if (ex) {
          idMap.set(o.id, ex.id);
          if (upsert) {
            const upd: Order = {
              ...ex,
              pelanggan: o.pelanggan || ex.pelanggan,
              proyek: o.proyek || ex.proyek,
              wilayah_penjualan: o.wilayah_penjualan ?? ex.wilayah_penjualan,
              kode_klasifikasi: o.kode_klasifikasi || ex.kode_klasifikasi,
              kategori_sheet: o.kategori_sheet || ex.kategori_sheet,
              tanggal_penerimaan_spprb: o.tanggal_penerimaan_spprb ?? ex.tanggal_penerimaan_spprb,
              jalur_default: o.jalur_default ?? ex.jalur_default,
              updated_at: t,
            };
            nextOrdersMap.set(ex.id, upd);
            upsertedOrders.push(upd);
          }
        } else {
          nextOrdersMap.set(o.id, o);
          idMap.set(o.id, o.id);
          existingOrders.set(orderKey(o), o);
          upsertedOrders.push(o);
        }
      }

      const itemKey = (i: OrderItem, oid: string) => `${oid}|${normKey(i.type_produk)}|${normKey(i.kode_sumber_daya)}`;
      const existingItems = new Map(d.order_items.map((i) => [itemKey(i, i.order_id), i]));
      const nextItemsMap = new Map(d.order_items.map((i) => [i.id, i]));
      const itemIdMap = new Map<string, string>();
      const upsertedItems: OrderItem[] = [];

      for (const i of inc.order_items ?? []) {
        const oid = idMap.get(i.order_id) ?? i.order_id;
        if (!nextOrdersMap.has(oid)) continue;
        const ex = existingItems.get(itemKey(i, oid));
        if (ex) {
          itemIdMap.set(i.id, ex.id);
          if (upsert) {
            const upd: OrderItem = {
              ...ex,
              qty_spprb: i.qty_spprb || ex.qty_spprb,
              prod_sd_minggu_lalu: i.prod_sd_minggu_lalu ?? ex.prod_sd_minggu_lalu,
              dist_sd_minggu_lalu: i.dist_sd_minggu_lalu ?? ex.dist_sd_minggu_lalu,
              volume_m3_per_unit: i.volume_m3_per_unit ?? ex.volume_m3_per_unit,
              harga_satuan: i.harga_satuan ?? ex.harga_satuan,
              lokasi: i.lokasi ?? ex.lokasi,
              keterangan: i.keterangan ?? ex.keterangan,
            };
            nextItemsMap.set(ex.id, upd);
            upsertedItems.push(upd);
          }
        } else {
          const n = { ...i, order_id: oid };
          nextItemsMap.set(n.id, n);
          itemIdMap.set(i.id, n.id);
          existingItems.set(itemKey(n, oid), n);
          upsertedItems.push(n);
        }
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
      const existingBat = new Set(d.stock_titipan.map((tRow) => `${tRow.order_item_id}|${tRow.nomor_bat}`));
      const newBat: StockTitipan[] = [];
      for (const tRow of inc.stock_titipan ?? []) {
        const iid = itemIdMap.get(tRow.order_item_id);
        if (!iid || existingBat.has(`${iid}|${tRow.nomor_bat}`)) continue;
        newBat.push({ ...tRow, id: uid(), order_item_id: iid });
      }
      changes.push(
        { table: "orders", type: "upsert", rows: upsertedOrders as never },
        { table: "order_items", type: "upsert", rows: upsertedItems as never },
        { table: "production_logs", type: "upsert", rows: newProd as never },
        { table: "distribution_logs", type: "upsert", rows: newDist as never },
        { table: "stock_titipan", type: "upsert", rows: newBat as never },
      );
      return {
        state: withAudit(
          {
            orders: Array.from(nextOrdersMap.values()),
            order_items: Array.from(nextItemsMap.values()),
            production_logs: [...d.production_logs, ...newProd],
            distribution_logs: [...d.distribution_logs, ...newDist],
            stock_titipan: [...d.stock_titipan, ...newBat],
          },
          "Import Excel",
          upsert ? "UPDATE" : "CREATE",
          `Impor workbook (${upsert ? "Upsert" : "Append"}): ${upsertedOrders.length} pesanan, ${upsertedItems.length} item, ${newDist.length} rit`,
        ),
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
