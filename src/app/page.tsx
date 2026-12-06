"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Boxes, Factory, Package, Target, Timer, Truck } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, SyncPill, WeekSelector } from "@/components/controls";
import { MonitoringSection } from "@/components/monitoring-table";
import { Card, CardBody, CardHeader, CardTitle, PageHeader, ProgressBar } from "@/components/ui/ui";
import { fmtNum, fmtPct, safeDiv, dayMonthShort } from "@/lib/format";
import { KATEGORI_LABEL, KATEGORI_ORDER, weekLabel } from "@/lib/wika";
import { cn } from "@/lib/cn";

function Kpi({ icon: Icon, label, value, sub, tone = "blue", children }: {
  icon: typeof Target; label: string; value: string; sub?: React.ReactNode; tone?: "blue" | "green" | "red" | "amber" | "navy"; children?: React.ReactNode;
}) {
  const t = { blue: "text-wika bg-wika-soft", green: "text-ok bg-ok-soft", red: "text-alert bg-alert-soft", amber: "text-warn bg-warn-soft", navy: "text-white bg-navy" }[tone];
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase leading-tight tracking-wide text-muted">{label}</span>
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", t)}><Icon className="size-4" /></span>
      </div>
      <div className="num mt-2 text-2xl font-bold leading-none text-navy">{value}</div>
      {sub ? <div className="mt-1.5 text-[11px] text-muted">{sub}</div> : null}
      {children}
    </Card>
  );
}

export default function DashboardPage() {
  const { computed, loading, error, minggu, snap } = useData();

  const analytics = React.useMemo(() => {
    if (!computed || !snap) return null;
    const t = computed.totals;
    const pct = safeDiv(t.achievement, t.qty) * 100;
    const nBat = snap.stock_titipan.length;
    const activeOrderItems = computed.rows.filter((r) => r.qty > 0).length;
    const chart = computed.days.map((d, i) => ({
      hari: dayMonthShort(d).replace(/ \w{3}$/, ""),
      Produksi: t.prodDays[i],
      Distribusi: t.distDays[i],
    }));
    const hasData = chart.some((c) => c.Produksi > 0 || c.Distribusi > 0);
    return { t, pct, nBat, activeOrderItems, chart, hasData };
  }, [computed, snap]);

  if (loading && !computed) return <SkeletonPage />;
  if (error && !computed) return <div className="rounded-lg border border-alert/30 bg-alert-soft p-4 text-sm text-alert">Gagal memuat data: {error}</div>;
  if (!computed || !snap || !analytics) return null;
  const { t, pct, nBat, activeOrderItems, chart, hasData } = analytics;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Executive Command Center"
        subtitle="Monitoring produksi, distribusi & stock real-time — menggantikan workbook ADPROD (MG) 38 sheet."
      />
      {/* control bar */}
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <WeekSelector className="md:max-w-xl" />
        <div className="flex flex-wrap items-center gap-2">
          <SyncPill />
          <ExportButton />
        </div>
      </div>

      {/* KPI strip */}
      <section aria-label="Indikator kinerja utama" className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi icon={Target} label="Total Target SPPrB" value={fmtNum(t.qty)} sub={<>batang · <span className="num">{fmtNum(activeOrderItems)}</span> item pesanan</>} tone="navy" />
        <Kpi icon={Factory} label="Realisasi Produksi s/d Hari Ini" value={fmtNum(t.prodIni)} sub={<span className="num font-semibold text-wika-dark">{fmtPct(pct)} pencapaian</span>}>
          <ProgressBar className="mt-2" value={pct} tone={pct >= 80 ? "green" : "blue"} />
        </Kpi>
        <Kpi icon={Timer} label="Sisa Produksi (Backlog)" value={fmtNum(t.backlog)} sub="batang belum terproduksi" tone={t.backlog > 0 ? "red" : "green"} />
        <Kpi icon={Truck} label="Realisasi Distribusi" value={fmtNum(t.distMinggu)} sub={<><span className="num font-semibold text-navy">{fmtNum(t.totalRit)}</span> rit · minggu ini</>} />
        <Kpi icon={Boxes} label="Posisi Stock Aktif" value={fmtNum(t.stockAktif)} sub="ready di yard" tone="green" />
        <Kpi icon={Package} label="Posisi Stock Titipan" value={fmtNum(t.stockTitipan)} sub={<><span className="num">{fmtNum(nBat)}</span> BAT tercatat</>} tone="amber" />
      </section>

      {/* analytics */}
      <section className="grid gap-3 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Produksi vs Distribusi Harian (Kamis–Rabu)</CardTitle>
            <span className="num text-[11px] text-muted">{weekLabel(minggu).split("•")[0]}</span>
          </CardHeader>
          <CardBody>
            <div className="h-64 w-full" role="img" aria-label="Grafik batang produksi versus distribusi harian">
              {hasData ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={chart} margin={{ top: 6, right: 6, left: -12, bottom: 0 }} barGap={3}>
                    <CartesianGrid vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="hari" tickLine={false} axisLine={{ stroke: "#E2E8F0" }} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => fmtNum(v)} />
                    <Tooltip cursor={{ fill: "#F1F5F9" }} formatter={(v) => `${fmtNum(Number(v))} btg`} contentStyle={{ borderRadius: 6, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }} />
                    <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Produksi" fill="#0077C8" radius={[3, 3, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="Distribusi" fill="#0B1F3A" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada realisasi pada minggu ini.</div>
              )}
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Progress Pencapaian per Kategori Produk</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            {(["TP_BULAT", "TP_KOTAK", "TL", "PRACETAK"] as const).map((k) => {
              const c = computed.byKategori[k];
              const p = safeDiv(c.achievement, c.qty) * 100;
              return (
                <div key={k}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{KATEGORI_LABEL[k]}</span>
                    <span className="num text-sm font-bold text-navy">{fmtPct(p)}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progres ${KATEGORI_LABEL[k]}`}>
                    <div className={cn("h-full rounded-full", p >= 80 ? "bg-ok" : p >= 50 ? "bg-wika" : "bg-warn")} style={{ width: `${Math.min(100, p)}%` }} />
                  </div>
                  <div className="num mt-1 flex justify-between text-[11px] text-muted">
                    <span>{fmtNum(c.achievement)} / {fmtNum(c.qty)} btg</span>
                    <span>Backlog {fmtNum(c.backlog)} · Stock {fmtNum(c.stockAktif)}</span>
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      </section>

      <MonitoringSection />
    </div>
  );
}

function SkeletonPage() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-slate-200/70" />)}
      </div>
      <div className="h-72 animate-pulse rounded-lg bg-slate-200/70" />
    </div>
  );
}
export { SkeletonPage };
void KATEGORI_ORDER;
