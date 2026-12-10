"use client";
import * as React from "react";
import { createBrowserClient } from "@supabase/ssr";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import type { Mutation, Snapshot } from "@/lib/types";
import { computeMonitoring, weekOf, weekStartOf, type Computed } from "@/lib/wika";
import { cn } from "@/lib/cn";

export type DemoMode = "full" | "p2" | "dist" | "exec";
type ToastTone = "ok" | "err" | "info";
interface Toast { id: number; msg: string; tone: ToastTone }

export const DEFAULT_SPREADSHEET_ID = "11kq7YKpFdcFNku99Wi26TUp2W13ISPI474IRhzfEhm8";
export const DEFAULT_SHEETS_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit?gid=0#gid=0`;

interface Ctx {
  snap: Snapshot | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: (manual?: boolean) => Promise<void>;
  dispatch: (m: Mutation, okMsg?: string) => Promise<boolean>;
  minggu: number;
  setMinggu: (n: number) => void;
  weekStart: string;
  computed: Computed | null;
  mode: DemoMode;
  setMode: (m: DemoMode) => void;
  syncing: boolean;
  syncNow: () => Promise<{ status: string; message: string; preview?: { name: string; rows: (string | number | null)[][] }[] } | null>;
  toast: (msg: string, tone?: ToastTone) => void;
  sheetsUrl: string;
}

const DataCtx = React.createContext<Ctx | null>(null);
export function useData(): Ctx {
  const c = React.useContext(DataCtx);
  if (!c) throw new Error("useData must be used inside DataProvider");
  return c;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [snap, setSnap] = React.useState<Snapshot | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [minggu, setMinggu] = React.useState(44);
  const [mode, setModeState] = React.useState<DemoMode>("full");
  const [syncing, setSyncing] = React.useState(false);
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const bc = React.useRef<BroadcastChannel | null>(null);
  const inflight = React.useRef(false);
  const initialized = React.useRef(false);

  const toast = React.useCallback((msg: string, tone: ToastTone = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refresh = React.useCallback(async (manual = false) => {
    if (inflight.current) return;
    inflight.current = true;
    if (manual) setRefreshing(true);
    try {
      const res = await fetch("/api/data", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal memuat data");
      setSnap(json as Snapshot);
      setError(null);
      if (manual) toast("Data berhasil diperbarui dari server.", "ok");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data");
      if (manual) toast("Gagal memperbarui data.", "err");
    } finally {
      inflight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  // restore persisted UI prefs
  React.useEffect(() => {
    try {
      const m = localStorage.getItem("wika-mode") as DemoMode | null;
      if (m && ["full", "p2", "dist", "exec"].includes(m)) setModeState(m);
      const w = Number(localStorage.getItem("wika-minggu"));
      if (w > 0) setMinggu(w);
    } catch { /* ignore */ }
  }, []);

  // Fetch ONCE on initial mount + listen to cross-tab BroadcastChannel + silent refresh on tab focus/visibility
  React.useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      refresh();
    }
    try {
      bc.current = new BroadcastChannel("wika-sync");
      bc.current.onmessage = () => refresh();
    } catch { /* unsupported */ }

    let lastFocusSync = 0;
    const silentSync = () => {
      const now = Date.now();
      if (now - lastFocusSync < 1500) return;
      lastFocusSync = now;
      refresh(false);
    };
    const onFocus = () => silentSync();
    const onVisibility = () => {
      if (document.visibilityState === "visible") silentSync();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      bc.current?.close();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  // Supabase Realtime (only when env configured)
  React.useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const client = createBrowserClient(url, key);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bump = () => { clearTimeout(timer); timer = setTimeout(() => refresh(), 500); };
    const ch = client.channel("wika-realtime");
    for (const table of ["orders", "order_items", "production_logs", "distribution_logs", "stock_titipan", "inventory_items", "inventory_transactions", "audit_logs", "sync_logs"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table }, bump);
    }
    ch.subscribe();
    return () => { clearTimeout(timer); client.removeChannel(ch); };
  }, [refresh]);

  const dispatch = React.useCallback(async (m: Mutation, okMsg?: string) => {
    try {
      const res = await fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(m) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal menyimpan");
      setSnap(json as Snapshot);
      bc.current?.postMessage("changed");
      if (okMsg) toast(okMsg, "ok");
      // auto-sync is debounced server-side (~2.5s) -> refresh once afterwards to show the new sync log
      const invOnly = ["createInventoryItem", "updateInventoryItem", "deleteInventoryItem", "addInventoryTransaction", "updateInventoryTransaction", "deleteInventoryTransaction", "mergeInventory"].includes(m.op);
      if ((json as Snapshot).settings.auto_sync && m.op !== "updateSettings" && !invOnly) setTimeout(() => refresh(), 3800);
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal menyimpan", "err");
      return false;
    }
  }, [refresh, toast]);

  const syncNow = React.useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync/google-sheets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ minggu }) });
      const json = await res.json();
      await refresh();
      bc.current?.postMessage("changed");
      toast(json.message ?? "Sinkronisasi selesai", json.status === "FAILED" ? "err" : json.status === "DRY_RUN" ? "info" : "ok");
      return json;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Sinkronisasi gagal", "err");
      return null;
    } finally {
      setSyncing(false);
    }
  }, [minggu, refresh, toast]);

  const setMode = React.useCallback((m: DemoMode) => {
    setModeState(m);
    try { localStorage.setItem("wika-mode", m); } catch { /* ignore */ }
  }, []);
  const setMingguPersist = React.useCallback((n: number) => {
    setMinggu(n);
    try { localStorage.setItem("wika-minggu", String(n)); } catch { /* ignore */ }
  }, []);

  const weekStart = weekStartOf(minggu);
  const computed = React.useMemo(
    () => (snap ? computeMonitoring(snap.orders, snap.order_items, snap.production_logs, snap.distribution_logs, snap.stock_titipan, weekStart) : null),
    [snap, weekStart],
  );

  const sheetsUrl = React.useMemo(() => {
    const id = snap?.settings?.spreadsheet_id || snap?.sheets?.spreadsheet_id || DEFAULT_SPREADSHEET_ID;
    return `https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`;
  }, [snap?.settings?.spreadsheet_id, snap?.sheets?.spreadsheet_id]);

  const value = React.useMemo<Ctx>(
    () => ({
      snap, loading, refreshing, error, refresh, dispatch, minggu, setMinggu: setMingguPersist, weekStart, computed, mode, setMode, syncing, syncNow, toast, sheetsUrl,
    }),
    [snap, loading, refreshing, error, refresh, dispatch, minggu, setMingguPersist, weekStart, computed, mode, setMode, syncing, syncNow, toast, sheetsUrl],
  );

  return (
    <DataCtx.Provider value={value}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-3 md:bottom-6 md:items-end md:pr-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "slide-up pointer-events-auto flex max-w-md items-start gap-2 rounded-md border bg-surface px-3 py-2.5 text-sm",
              t.tone === "ok" && "border-ok/40", t.tone === "err" && "border-alert/40", t.tone === "info" && "border-wika/40",
            )}
          >
            {t.tone === "ok" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : t.tone === "err" ? <XCircle className="mt-0.5 size-4 shrink-0 text-alert" /> : <Info className="mt-0.5 size-4 shrink-0 text-wika" />}
            <span className="text-ink">{t.msg}</span>
          </div>
        ))}
      </div>
    </DataCtx.Provider>
  );
}

export { weekOf };
