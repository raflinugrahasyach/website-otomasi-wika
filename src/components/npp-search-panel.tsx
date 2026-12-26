"use client";
import * as React from "react";
import { ChevronDown, ChevronUp, Package, Search, X } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { Badge, ProgressBar } from "@/components/ui/ui";
import { fmtNum, fmtPct, safeDiv } from "@/lib/format";
import { KATEGORI_LABEL } from "@/lib/wika";

export function NppSearchInput({
  value,
  onChange,
  placeholder = "Cari No. NPP…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative min-w-[190px] sm:w-56">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Cari berdasarkan Nomor NPP"
        className="focus-ring num min-h-[38px] w-full rounded-lg border border-wika/35 bg-white/95 pl-8 pr-7 text-xs font-semibold text-navy placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian NPP"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:bg-slate-100 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Real-time NPP Progress Summary Banner shown when the user searches by No. NPP
 * on `/produksi` or `/distribusi`. Aggregates across ALL weeks (All-Time).
 */
export function NppProgressBanner({ query }: { query: string }) {
  const { snap } = useData();
  const [expanded, setExpanded] = React.useState(false);

  const summary = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !snap) return null;

    const matchedOrders = snap.orders.filter((o) => o.no_npp.toLowerCase().includes(q));
    if (matchedOrders.length === 0) return { empty: true as const, query };

    const orderIds = new Set(matchedOrders.map((o) => o.id));
    const orderMap = new Map(matchedOrders.map((o) => [o.id, o]));
    const matchedItems = snap.order_items.filter((i) => orderIds.has(i.order_id));

    const prodByItem = new Map<string, number>();
    const distByItem = new Map<string, number>();
    const titipDistByItem = new Map<string, number>();
    const titipAwalByItem = new Map<string, number>();

    for (const l of snap.production_logs) {
      prodByItem.set(l.order_item_id, (prodByItem.get(l.order_item_id) ?? 0) + (l.ri_realisasi || 0));
    }
    for (const l of snap.distribution_logs) {
      distByItem.set(l.order_item_id, (distByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      if (l.jenis_stok === "TITIPAN") {
        titipDistByItem.set(l.order_item_id, (titipDistByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      }
    }
    for (const t of snap.stock_titipan) {
      titipAwalByItem.set(t.order_item_id, (titipAwalByItem.get(t.order_item_id) ?? 0) + (t.qty_awal || 0));
    }

    let totalTarget = 0;
    let totalProd = 0;
    let totalDist = 0;
    let totalAktif = 0;
    let totalTitipan = 0;

    const itemRows = matchedItems.map((it) => {
      const ord = orderMap.get(it.order_id)!;
      const target = it.qty_spprb || 0;
      const prod = (it.prod_sd_minggu_lalu || 0) + (prodByItem.get(it.id) ?? 0);
      const dist = (it.dist_sd_minggu_lalu || 0) + (distByItem.get(it.id) ?? 0);
      const titipan = Math.max(0, (titipAwalByItem.get(it.id) ?? 0) - (titipDistByItem.get(it.id) ?? 0));
      const aktif = Math.max(0, prod - dist - titipan);
      const backlog = Math.max(0, target - prod);

      totalTarget += target;
      totalProd += prod;
      totalDist += dist;
      totalAktif += aktif;
      totalTitipan += titipan;

      return { it, ord, target, prod, dist, backlog, aktif, titipan };
    });

    const backlog = Math.max(0, totalTarget - totalProd);
    const pctProd = Math.min(100, safeDiv(totalProd, totalTarget) * 100);
    const pctDist = Math.min(100, safeDiv(totalDist, totalTarget) * 100);
    const primary = matchedOrders[0];

    return {
      empty: false as const,
      matchedOrders,
      primary,
      itemRows,
      totalTarget,
      totalProd,
      totalDist,
      backlog,
      totalAktif,
      totalTitipan,
      pctProd,
      pctDist,
    };
  }, [query, snap]);

  if (!summary) return null;

  if (summary.empty) {
    return (
      <div className="rounded-xl border border-amber-300/70 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
        Tidak ditemukan pesanan dengan No. NPP mengandung <b className="num">"{summary.query}"</b>.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-wika/35 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-wika/15 bg-wika-soft/50 px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy" className="num">
              {summary.matchedOrders.length === 1 ? summary.primary.no_npp : `${summary.matchedOrders.length} NPP Cocok`}
            </Badge>
            <span className="text-xs font-extrabold text-navy">{summary.primary.pelanggan}</span>
            <Badge tone="blue">{KATEGORI_LABEL[summary.primary.kategori_sheet]}</Badge>
            <Badge tone="outline" className="num">{summary.itemRows.length} Type Produk</Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-600">{summary.primary.proyek}</p>
        </div>

        {summary.itemRows.length > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="focus-ring inline-flex items-center gap-1 rounded-md border border-wika/30 bg-white px-2.5 py-1 text-[11px] font-bold text-wika-dark hover:bg-wika-soft"
          >
            <Package className="size-3.5" />
            <span>{expanded ? "Tutup Rincian Tipe" : `Rincian ${summary.itemRows.length} Tipe Produk`}</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        ) : null}
      </div>

      {/* 5 Metric Strip */}
      <div className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Target SPPrB</div>
          <div className="num mt-0.5 text-lg font-extrabold text-navy">{fmtNum(summary.totalTarget)} <span className="text-[10px] font-normal text-muted">btg</span></div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Sudah Produksi</div>
          <div className="num mt-0.5 flex items-baseline gap-1.5 text-lg font-extrabold text-wika-dark">
            {fmtNum(summary.totalProd)}
            <span className="text-[11px] font-bold text-wika">({fmtPct(summary.pctProd)})</span>
          </div>
          <ProgressBar className="mt-1" value={summary.pctProd} tone={summary.pctProd >= 100 ? "green" : "blue"} />
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Sudah Distribusi</div>
          <div className="num mt-0.5 flex items-baseline gap-1.5 text-lg font-extrabold text-ok">
            {fmtNum(summary.totalDist)}
            <span className="text-[11px] font-bold text-ok">({fmtPct(summary.pctDist)})</span>
          </div>
          <ProgressBar className="mt-1" value={summary.pctDist} tone="green" />
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Sisa Produksi (Backlog)</div>
          <div className={`num mt-0.5 text-lg font-extrabold ${summary.backlog > 0 ? "text-alert" : "text-ok"}`}>
            {fmtNum(summary.backlog)} <span className="text-[10px] font-normal text-muted">btg</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Stok Saat Ini di Yard</div>
          <div className="num mt-0.5 text-sm font-extrabold text-navy">
            <span className="text-ok">Aktif: {fmtNum(summary.totalAktif)}</span>
            <span className="mx-1 text-slate-300">|</span>
            <span className="text-warn">Titipan: {fmtNum(summary.totalTitipan)}</span>
          </div>
        </div>
      </div>

      {/* Expandable Per-Type Breakdown */}
      {expanded ? (
        <div className="overflow-x-auto border-t border-line bg-slate-50/70">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-line text-[10px] uppercase text-muted">
                <th className="px-3 py-1.5 text-left font-bold">NPP / SPPrB</th>
                <th className="px-2 py-1.5 text-left font-bold">Type Produk</th>
                <th className="px-2 py-1.5 text-right font-bold">Target</th>
                <th className="px-2 py-1.5 text-right font-bold">Produksi</th>
                <th className="px-2 py-1.5 text-right font-bold">Distribusi</th>
                <th className="px-2 py-1.5 text-right font-bold">Backlog</th>
                <th className="px-2 py-1.5 text-right font-bold">Stok Aktif</th>
                <th className="px-3 py-1.5 text-right font-bold">Titipan</th>
              </tr>
            </thead>
            <tbody>
              {summary.itemRows.map((r) => (
                <tr key={r.it.id} className="border-b border-line/60 last:border-b-0">
                  <td className="num px-3 py-1.5 text-muted">{r.ord.no_npp}</td>
                  <td className="num px-2 py-1.5 font-semibold text-navy">{r.it.type_produk}</td>
                  <td className="num px-2 py-1.5 text-right">{fmtNum(r.target)}</td>
                  <td className="num px-2 py-1.5 text-right font-bold text-wika-dark">{fmtNum(r.prod)}</td>
                  <td className="num px-2 py-1.5 text-right font-bold text-ok">{fmtNum(r.dist)}</td>
                  <td className={`num px-2 py-1.5 text-right font-bold ${r.backlog > 0 ? "text-alert" : "text-ok"}`}>{fmtNum(r.backlog)}</td>
                  <td className="num px-2 py-1.5 text-right text-ok">{fmtNum(r.aktif)}</td>
                  <td className="num px-3 py-1.5 text-right text-warn">{fmtNum(r.titipan)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
