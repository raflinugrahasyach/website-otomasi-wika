"use client";
import * as React from "react";
import type { ColumnDef, ColumnFiltersState, FilterFn } from "@tanstack/react-table";
import { CheckCircle2 } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { Badge, Card, ProgressBar, Segmented, Select } from "@/components/ui/ui";
import { useData } from "@/components/providers/data-provider";
import { fmtNum, fmtNumDash, fmtPct, fmtDate, safeDiv, dayMonthShort } from "@/lib/format";
import { DAY_LABELS, KATEGORI_ORDER, KATEGORI_TAB, sisaTone, wilayahShort, type MonitoringRow } from "@/lib/wika";
import { cn } from "@/lib/cn";
import type { KategoriSheet } from "@/lib/types";

type TabKey = KategoriSheet | "PROYEK";
type StatusFilter = "ALL" | "OPEN" | "DONE" | "STOCK";

const Num = ({ v, strong, className }: { v: number; strong?: boolean; className?: string }) => (
  <span className={cn("num block text-right", v === 0 ? "text-slate-300" : "text-ink", strong && "font-bold", className)}>{fmtNumDash(v)}</span>
);

function SisaCell({ sisa, progres, qty }: { sisa: number; progres: number; qty: number }) {
  const tone = sisaTone(sisa, progres, qty);
  if (tone === "none") return <span className="num block text-right text-slate-300">–</span>;
  if (tone === "done") return <span className="num inline-flex w-full items-center justify-end gap-1 font-bold text-ok"><CheckCircle2 className="size-3.5" />0</span>;
  const cls = { over: "text-wika-dark", warn: "text-warn", risk: "text-alert" }[tone];
  return <span className={cn("num block text-right font-bold", cls)}>{sisa > 0 ? `+${fmtNum(sisa)}` : fmtNum(sisa)}</span>;
}

const statusFilterFn: FilterFn<MonitoringRow> = (row, _id, value: StatusFilter) => {
  const r = row.original;
  if (value === "OPEN") return r.qty > 0 && r.prodIni < r.qty;
  if (value === "DONE") return r.qty > 0 && r.prodIni >= r.qty;
  if (value === "STOCK") return r.stockAktif > 0;
  return true;
};
const wilayahFilterFn: FilterFn<MonitoringRow> = (row, _id, value: string) => (value ? (row.original.order.wilayah_penjualan ?? "").startsWith(value) : true);

function useColumns(days: string[]): ColumnDef<MonitoringRow, unknown>[] {
  return React.useMemo(() => {
    const dayCols = (kind: "prod" | "dist"): ColumnDef<MonitoringRow, unknown>[] =>
      DAY_LABELS.map((d, i) => ({
        id: `${kind}-${i}`,
        header: () => (<span className="flex flex-col items-end leading-tight"><span>{d}</span><span className="num text-[9px] font-medium normal-case opacity-60">{days[i] ? Number(days[i].slice(8)) : ""}</span></span>),
        accessorFn: (r) => (kind === "prod" ? r.prodDays[i] : r.distDays[i]),
        cell: (c) => <Num v={c.getValue() as number} />,
        meta: { className: "min-w-[34px]", headerClassName: "text-right" },
      }));
    return [
      {
        id: "pesanan", header: "Pesanan", accessorFn: (r) => r.order.pelanggan,
        meta: { sticky: true, stickyLeft: 0, className: "min-w-[230px] max-w-[290px]", headerClassName: "min-w-[230px]" },
        cell: ({ row }) => {
          const { order } = row.original;
          return (
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="num font-semibold text-navy">{order.no_npp}</span>
                <Badge tone="blue" title="Kode klasifikasi SPPrB">{order.kode_klasifikasi}</Badge>
                <Badge tone="outline">{wilayahShort(order.wilayah_penjualan)}</Badge>
              </div>
              <div className="truncate font-semibold text-ink" title={order.pelanggan}>{order.pelanggan || "–"}</div>
              <div className="num text-[11px] text-muted">{order.no_spprb || "–"}</div>
              <div className="line-clamp-2 text-[11px] leading-snug text-muted" title={order.proyek}>{order.proyek}</div>
            </div>
          );
        },
      },
      { id: "kode", header: "Kode SD", accessorFn: (r) => r.item.kode_sumber_daya, cell: (c) => <span className="num text-[11px]">{c.getValue() as string}</span>, meta: { className: "min-w-[96px]" } },
      { id: "type", header: "Type Produk", accessorFn: (r) => r.item.type_produk, cell: (c) => <span className="num block min-w-[150px] text-[11px] font-medium">{c.getValue() as string}</span> },
      { id: "qty", header: "Qty SPPrB", accessorFn: (r) => r.qty, cell: (c) => <Num v={c.getValue() as number} strong />, meta: { headerClassName: "text-right" } },
      {
        id: "g-prod", header: "Realisasi Produksi",
        columns: [
          { id: "prodLL", header: "s/d Hr Lalu", accessorFn: (r) => r.prodLL, cell: (c) => <Num v={c.getValue() as number} />, meta: { headerClassName: "text-right" } },
          ...dayCols("prod"),
          { id: "prodIni", header: "s/d Hr Ini", accessorFn: (r) => r.prodIni, cell: (c) => <Num v={c.getValue() as number} strong />, meta: { headerClassName: "text-right bg-wika-soft", className: "bg-wika-soft/40" } },
          { id: "sisaProd", header: "Sisa Prod.", accessorFn: (r) => r.sisaProd, cell: ({ row }) => <SisaCell sisa={row.original.sisaProd} progres={row.original.progres} qty={row.original.qty} />, meta: { headerClassName: "text-right" } },
        ],
      },
      {
        id: "g-dist", header: "Realisasi Distribusi",
        columns: [
          { id: "distLL", header: "s/d Hr Lalu", accessorFn: (r) => r.distLL, cell: (c) => <Num v={c.getValue() as number} />, meta: { headerClassName: "text-right" } },
          ...dayCols("dist"),
          { id: "distIni", header: "s/d Hr Ini", accessorFn: (r) => r.distIni, cell: (c) => <Num v={c.getValue() as number} strong />, meta: { headerClassName: "text-right bg-wika-soft", className: "bg-wika-soft/40" } },
          {
            id: "sisaDist", header: "Sisa Distr.", accessorFn: (r) => r.sisaDist,
            cell: ({ row }) => <SisaCell sisa={row.original.sisaDist} progres={safeDiv(row.original.distIni, row.original.qty) * 100} qty={row.original.qty} />,
            meta: { headerClassName: "text-right" },
          },
        ],
      },
      {
        id: "g-stock", header: "Stock",
        columns: [
          { id: "stockAktif", header: "Aktif", accessorFn: (r) => r.stockAktif, cell: (c) => <Num v={c.getValue() as number} strong className={(c.getValue() as number) > 0 ? "text-ok" : ""} />, meta: { headerClassName: "text-right" } },
          { id: "stockTitipan", header: "Titipan", accessorFn: (r) => r.stockTitipan, cell: (c) => <Num v={c.getValue() as number} strong className={(c.getValue() as number) > 0 ? "text-warn" : ""} />, meta: { headerClassName: "text-right" } },
          {
            id: "progres", header: "Progres", accessorFn: (r) => r.progres,
            cell: ({ row }) => {
              const p = row.original.progres;
              return (
                <div className="min-w-[84px]">
                  <span className="num block text-right font-semibold">{fmtPct(p)}</span>
                  <ProgressBar value={p} tone={p >= 100 ? "green" : p >= 50 ? "blue" : p > 0 ? "amber" : "red"} />
                </div>
              );
            },
          },
        ],
      },
      { id: "wilayah", accessorFn: (r) => r.order.wilayah_penjualan ?? "", filterFn: wilayahFilterFn as never, header: "Wilayah" },
      { id: "status", accessorFn: (r) => r.progres, filterFn: statusFilterFn as never, header: "Status" },
    ];
  }, [days]);
}

function proyekColumns(): ColumnDef<MonitoringRow, unknown>[] {
  return [
    { id: "jalur", header: "Jalur", accessorFn: (r) => r.order.jalur_default ?? "–", cell: (c) => <span className="num font-semibold">{c.getValue() as string}</span> },
    {
      id: "pelanggan", header: "Pelanggan", accessorFn: (r) => r.order.pelanggan,
      cell: ({ row }) => (<div className="min-w-[200px]"><div className="font-semibold">{row.original.order.pelanggan}</div><div className="line-clamp-1 text-[11px] text-muted">{row.original.order.proyek}</div></div>),
    },
    { id: "type", header: "Type", accessorFn: (r) => r.item.type_produk, cell: (c) => <span className="num text-[11px]">{c.getValue() as string}</span> },
    { id: "spprb", header: "SPPrB", accessorFn: (r) => r.qty, cell: (c) => <Num v={c.getValue() as number} strong />, meta: { headerClassName: "text-right" } },
    { id: "prod", header: "Prod s/d Hr Ini", accessorFn: (r) => r.prodIni, cell: (c) => <Num v={c.getValue() as number} />, meta: { headerClassName: "text-right" } },
    { id: "sisa", header: "Sisa Prod", accessorFn: (r) => r.sisaProd, cell: ({ row }) => <SisaCell sisa={row.original.sisaProd} progres={row.original.progres} qty={row.original.qty} />, meta: { headerClassName: "text-right" } },
    { id: "aktif", header: "Stock Aktif", accessorFn: (r) => r.stockAktif, cell: (c) => <Num v={c.getValue() as number} className={(c.getValue() as number) > 0 ? "text-ok font-bold" : ""} />, meta: { headerClassName: "text-right" } },
    {
      id: "progres", header: "Progres (%)", accessorFn: (r) => r.progres,
      cell: ({ row }) => (<div className="min-w-[110px]"><span className="num block text-right font-semibold">{fmtPct(row.original.progres)}</span><ProgressBar value={row.original.progres} tone={row.original.progres >= 80 ? "green" : row.original.progres >= 50 ? "blue" : "amber"} /></div>),
    },
  ];
}

export function MonitoringSection() {
  const { computed } = useData();
  const [tab, setTab] = React.useState<TabKey>("PRACETAK");
  const [wilayah, setWilayah] = React.useState("");
  const [status, setStatus] = React.useState<StatusFilter>("ALL");
  const cols = useColumns(computed?.days ?? []);
  const pcols = React.useMemo(proyekColumns, []);

  const byKat = React.useMemo(() => {
    const m: Record<string, MonitoringRow[]> = { PRACETAK: [], TP_KOTAK: [], TP_BULAT: [], TL: [] };
    (computed?.rows ?? []).forEach((r) => m[r.order.kategori_sheet]?.push(r));
    return m as Record<KategoriSheet, MonitoringRow[]>;
  }, [computed]);

  const proyekRows = React.useMemo(
    () => (computed?.rows ?? []).filter((r) => r.qty > 0 && r.prodIni < r.qty && r.order.kategori_sheet !== undefined),
    [computed],
  );

  const filters: ColumnFiltersState = React.useMemo(
    () => [
      ...(wilayah ? [{ id: "wilayah", value: wilayah }] : []),
      ...(status !== "ALL" ? [{ id: "status", value: status }] : []),
    ],
    [wilayah, status],
  );

  const searchText = React.useCallback(
    (r: MonitoringRow) => `${r.order.no_npp} ${r.order.no_spprb} ${r.order.pelanggan} ${r.order.proyek} ${r.item.type_produk} ${r.item.kode_sumber_daya}`,
    [],
  );

  const tabs: { value: TabKey; label: string; count: number }[] = React.useMemo(
    () => [
      ...KATEGORI_ORDER.map((k) => ({ value: k as TabKey, label: KATEGORI_TAB[k], count: byKat[k].length })),
      { value: "PROYEK" as TabKey, label: "PROYEK BERJALAN", count: proyekRows.length },
    ],
    [byKat, proyekRows.length],
  );

  const kt = tab !== "PROYEK" ? computed?.byKategori[tab] : null;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <Segmented<TabKey> value={tab} onChange={setTab} options={tabs} />
        {tab !== "PROYEK" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Filter wilayah" value={wilayah} onChange={(e) => setWilayah(e.target.value)} className="min-h-[44px] md:min-h-9 text-xs font-semibold">
              <option value="">Semua Wilayah</option>
              <option value="WP-4">WP-4 Balikpapan</option>
              <option value="WP-5">WP-5 Surabaya</option>
              <option value="WP-6">WP-6 Sulawesi</option>
            </Select>
            <Select aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className="min-h-[44px] md:min-h-9 text-xs font-semibold">
              <option value="ALL">Status: Semua</option>
              <option value="OPEN">Belum Selesai</option>
              <option value="DONE">Selesai 100%</option>
              <option value="STOCK">Ada Stock Aktif</option>
            </Select>
          </div>
        ) : null}
      </div>
      {kt ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-line bg-slate-50 px-3 py-2 text-[11px] sm:grid-cols-5">
          {[
            ["Qty SPPrB", kt.qty], ["Prod s/d Hari Ini", kt.prodIni], ["Distribusi Minggu Ini", kt.distMinggu], ["Stock Aktif", kt.stockAktif], ["Stock Titipan", kt.stockTitipan],
          ].map(([l, v]) => (
            <div key={l as string} className="flex items-baseline justify-between gap-2 sm:block"><span className="text-muted">{l}</span> <b className="num text-navy sm:block sm:text-sm">{fmtNum(v as number)}</b></div>
          ))}
        </div>
      ) : null}
      {tab === "PROYEK" ? (
        <DataTable<MonitoringRow>
          key="proyek" columns={pcols} data={proyekRows} searchText={searchText} searchPlaceholder="Cari pelanggan, proyek, type…" pageSize={25}
          getRowId={(r) => r.item.id} emptyText="Tidak ada proyek berjalan"
          defaultSorting={[{ id: "progres", desc: false }]}
        />
      ) : (
        <DataTable<MonitoringRow>
          key={tab} columns={cols} data={byKat[tab]} searchText={searchText} searchPlaceholder="Cari NPP, SPPrB, pelanggan, proyek, type…"
          columnFilters={filters} columnVisibility={{ wilayah: false, status: false }} pageSize={25} getRowId={(r) => r.item.id}
          emptyText="Tidak ada pesanan yang cocok" maxHeight="calc(100vh - 18rem)"
        />
      )}
      <div className="border-t border-line px-3 py-2 text-[11px] text-muted">
        <span className="num">Sisa Produksi = Prod s/d Hari Ini − Qty SPPrB</span> · negatif = masih harus diproduksi · <b className="text-ok">0 = selesai</b> · amber/merah = tertinggal.
        {computed ? <span className="num"> Periode {dayMonthShort(computed.start)} – {dayMonthShort(computed.end)} {fmtDate(computed.end).slice(-4)}.</span> : null}
      </div>
    </Card>
  );
}
