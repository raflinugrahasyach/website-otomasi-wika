"use client";
import * as React from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CheckCircle2, ClipboardCheck, Factory, FileCheck2, Gauge, TrendingUp } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, SyncPill } from "@/components/controls";
import { Badge, Button, Card, CardBody, CardHeader, CardTitle, EmptyState, Input, PageHeader, ProgressBar, Segmented } from "@/components/ui/ui";
import { dayMonthShort, dayName, fmtDate, fmtNum, fmtPct, fmtSigned, safeDiv } from "@/lib/format";
import { KATEGORI_LABEL } from "@/lib/wika";
import { getWikaWeek, getWikaWeekForDate, getWikaWeeksForYear, SUPPORTED_WIKA_YEARS } from "@/lib/wika-calendar";
import type { KategoriSheet, StatusApproval } from "@/lib/types";
import { cn } from "@/lib/cn";

const PIE_COLORS: Record<KategoriSheet, string> = {
  TP_BULAT: "#0077C8",
  TP_KOTAK: "#0B1F3A",
  TL: "#10B981",
  PRACETAK: "#D97706",
};

const STATUS_COLORS: Record<StatusApproval, string> = {
  DISETUJUI: "#10B981",
  DIPERIKSA: "#0077C8",
  DRAFT: "#D97706",
};

const STATUS_LABEL: Record<StatusApproval, string> = {
  DISETUJUI: "Disetujui",
  DIPERIKSA: "Diperiksa",
  DRAFT: "Draft",
};

interface BarLabelProps {
  x?: string | number;
  y?: string | number;
  width?: string | number;
  value?: string | number | boolean | null;
}

function renderBarNumLabel(color: string) {
  return function BarNumLabel(props: BarLabelProps) {
    const nx = Number(props.x);
    const ny = Number(props.y);
    const nw = Number(props.width);
    const nv = Number(props.value);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || !Number.isFinite(nv) || nv <= 0) return null;
    return (
      <text x={nx + nw / 2} y={ny - 6} textAnchor="middle" fill={color} fontSize={10.5} fontWeight={600}>
        {fmtNum(Math.round(nv))}
      </text>
    );
  };
}

interface PieSliceLabelProps {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  percent?: number;
}

function renderDonutPct(props: PieSliceLabelProps) {
  const { cx = 0, cy = 0, midAngle = 0, innerRadius = 0, outerRadius = 0, percent = 0 } = props;
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.52;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#FFFFFF" textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontWeight={700}>
      {`${Math.round(percent * 100)}%`}
    </text>
  );
}

function StatCard({ icon: Icon, label, value, sub, tone = "blue", children }: {
  icon: typeof Factory; label: string; value: string; sub?: React.ReactNode; tone?: "blue" | "green" | "red" | "amber" | "navy"; children?: React.ReactNode;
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

export default function MonitoringProduksiPage() {
  const { snap, loading, error } = useData();
  const [barMode, setBarMode] = React.useState<"JALUR" | "HARIAN">("JALUR");
  const [pieMode, setPieMode] = React.useState<"KATEGORI" | "STATUS">("KATEGORI");
  const [filterDate, setFilterDate] = React.useState("");
  const [selectedYear, setSelectedYear] = React.useState<number>(2026);
  const [selectedWeek, setSelectedWeek] = React.useState<number | "ALL" | null>(null);

  // Detect all WIKA weeks that actually contain production_logs & pick the most recent populated week by default
  const availableWeeks = React.useMemo(() => {
    const map = new Map<string, { year: number; weekNumber: number }>();
    for (const l of snap?.production_logs ?? []) {
      const w = getWikaWeekForDate(l.tanggal);
      map.set(`${w.year}-${w.weekNumber}`, w);
    }
    return Array.from(map.values()).sort((a, b) => b.year - a.year || b.weekNumber - a.weekNumber);
  }, [snap?.production_logs]);

  const weeksWithDataSet = React.useMemo(
    () => new Set(availableWeeks.map((w) => `${w.year}-${w.weekNumber}`)),
    [availableWeeks],
  );

  const activeWeek: number | "ALL" = React.useMemo(() => {
    if (selectedWeek !== null) return selectedWeek;
    const latestInYear = availableWeeks.find((w) => w.year === selectedYear);
    if (latestInYear) return latestInYear.weekNumber;
    if (availableWeeks.length > 0) return availableWeeks[0].weekNumber;
    return "ALL";
  }, [selectedWeek, availableWeeks, selectedYear]);

  const yearWeeks = React.useMemo(() => getWikaWeeksForYear(selectedYear), [selectedYear]);

  const activeWeekObj = React.useMemo(() => {
    if (typeof activeWeek === "number") return getWikaWeek(selectedYear, activeWeek);
    return getWikaWeek(selectedYear, availableWeeks[0]?.weekNumber ?? 44);
  }, [activeWeek, selectedYear, availableWeeks]);

  const days = React.useMemo(() => activeWeekObj.dates.map((d) => d.iso), [activeWeekObj]);
  const activeWeekStart = activeWeekObj.startIso;
  const weekEnd = activeWeekObj.endIso;

  const analytics = React.useMemo(() => {
    if (!snap) return null;
    const orderMap = new Map(snap.orders.map((o) => [o.id, o]));
    const itemMap = new Map(snap.order_items.map((i) => [i.id, i]));

    const weekLogs = snap.production_logs.filter((l) => {
      if (filterDate) return l.tanggal === filterDate;
      if (activeWeek === "ALL") return true;
      return l.tanggal >= activeWeekStart && l.tanggal <= weekEnd;
    });

    let totalRa = 0;
    let totalRi = 0;
    const byJalur = new Map<string, { label: string; Rencana: number; Realisasi: number }>();
    const byDay = new Map<string, { label: string; Rencana: number; Realisasi: number }>(
      activeWeek === "ALL"
        ? []
        : days.map((d) => [d, { label: dayMonthShort(d).replace(/ \w{3}$/, ""), Rencana: 0, Realisasi: 0 }]),
    );
    const byKat: Record<KategoriSheet, number> = { TP_KOTAK: 0, TP_BULAT: 0, TL: 0, PRACETAK: 0 };
    const byStatus: Record<StatusApproval, number> = { DISETUJUI: 0, DIPERIKSA: 0, DRAFT: 0 };

    for (const l of weekLogs) {
      const ra = l.ra_rencana > 0 ? l.ra_rencana : l.ri_realisasi || 0;
      const ri = l.ri_realisasi || 0;
      totalRa += ra;
      totalRi += ri;

      const baseJalur = l.jalur === "ADPROD" ? "ADPROD" : `Jalur ${l.jalur.split("/")[0]}`;
      const j = byJalur.get(baseJalur) ?? { label: baseJalur, Rencana: 0, Realisasi: 0 };
      j.Rencana += ra;
      j.Realisasi += ri;
      byJalur.set(baseJalur, j);

      const dKey = l.tanggal;
      const dRow = byDay.get(dKey) ?? { label: dayMonthShort(dKey).replace(/ \w{3}$/, ""), Rencana: 0, Realisasi: 0 };
      dRow.Rencana += ra;
      dRow.Realisasi += ri;
      byDay.set(dKey, dRow);

      const it = itemMap.get(l.order_item_id);
      const ord = it ? orderMap.get(it.order_id) : undefined;
      if (ord) {
        byKat[ord.kategori_sheet] = (byKat[ord.kategori_sheet] ?? 0) + ri;
      }
      byStatus[l.status_approval] = (byStatus[l.status_approval] ?? 0) + 1;
    }

    const jalurData = Array.from(byJalur.values()).sort((a, b) => a.label.localeCompare(b.label));
    const dayData = Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    const katPie = (["TP_KOTAK", "TP_BULAT", "TL", "PRACETAK"] as KategoriSheet[])
      .map((k) => ({ name: KATEGORI_LABEL[k], value: byKat[k], color: PIE_COLORS[k] }))
      .filter((x) => x.value > 0);
    const statusPie = (["DISETUJUI", "DIPERIKSA", "DRAFT"] as StatusApproval[])
      .map((s) => ({ name: STATUS_LABEL[s], value: byStatus[s], color: STATUS_COLORS[s] }))
      .filter((x) => x.value > 0);

    const recentLogs = [...weekLogs].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.created_at.localeCompare(a.created_at));
    const selisih = totalRi - totalRa;
    const pct = safeDiv(totalRi, totalRa) * 100;

    return {
      orderMap, itemMap, totalRa, totalRi, selisih, pct, count: weekLogs.length,
      jalurData, dayData, katPie, statusPie, recentLogs,
    };
  }, [snap, activeWeek, activeWeekStart, weekEnd, days, filterDate]);

  if (loading && !snap) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-slate-200/70" />)}
        </div>
        <div className="h-72 animate-pulse rounded-lg bg-slate-200/70" />
      </div>
    );
  }
  if (error && !snap) return <div className="rounded-lg border border-alert/30 bg-alert-soft p-4 text-sm text-alert">Gagal memuat data: {error}</div>;
  if (!analytics) return null;

  const barData = barMode === "JALUR" ? analytics.jalurData : analytics.dayData;
  const pieData = pieMode === "KATEGORI" ? analytics.katPie : analytics.statusPie;
  const pieTotal = pieData.reduce((s, x) => s + x.value, 0);
  const periodLabel = filterDate
    ? fmtDate(filterDate)
    : activeWeek === "ALL"
      ? "Semua Minggu (All-Time)"
      : activeWeekObj.label;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard Produksi Harian (Monitoring P-2)"
        subtitle="Analitik real-time Rencana (Ra) vs Realisasi (Ri) yang terhubung langsung dengan input Produksi P2 dan BA."
      />

      {/* Control Bar */}
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih tahun operasional"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setFilterDate("");
            }}
            className="focus-ring num min-h-[40px] rounded-md border border-line bg-surface px-2.5 text-xs font-bold text-navy"
          >
            {SUPPORTED_WIKA_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select
            aria-label="Pilih minggu produksi (1-48)"
            value={String(activeWeek)}
            onChange={(e) => {
              const v = e.target.value;
              setSelectedWeek(v === "ALL" ? "ALL" : Number(v));
              setFilterDate("");
            }}
            className="focus-ring num min-h-[40px] rounded-md border border-line bg-surface px-3 text-xs font-semibold text-navy"
          >
            <option value="ALL">Semua Minggu (All-Time)</option>
            {yearWeeks.map((w) => (
              <option key={w.weekNumber} value={String(w.weekNumber)}>
                {w.label}{weeksWithDataSet.has(`${w.year}-${w.weekNumber}`) ? " • Ada Data" : ""}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              aria-label="Filter tanggal spesifik"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="min-h-10 w-auto text-xs"
            />
            {filterDate ? (
              <Button variant="outline" size="sm" onClick={() => setFilterDate("")}>
                Reset Tgl
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SyncPill />
          <ExportButton type="produksi" tanggal={filterDate || undefined} label="Export Rekap P-2 (.xlsx)" variant="navy" />
        </div>
      </div>

      {/* 5 Summary Cards */}
      <section aria-label="Ringkasan produksi harian" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard icon={Gauge} label="Total Rencana (Ra)" value={fmtNum(analytics.totalRa)} sub="batang ditargetkan" tone="navy" />
        <StatCard icon={Factory} label="Total Realisasi (Ri)" value={fmtNum(analytics.totalRi)} sub="batang terproduksi" tone="blue" />
        <StatCard icon={TrendingUp} label="Tingkat Pencapaian" value={fmtPct(analytics.pct)} sub="Ri terhadap Ra" tone={analytics.pct >= 95 ? "green" : "amber"}>
          <ProgressBar className="mt-2" value={analytics.pct} tone={analytics.pct >= 95 ? "green" : analytics.pct >= 75 ? "blue" : "amber"} />
        </StatCard>
        <StatCard
          icon={CheckCircle2}
          label="Selisih Deviasi (+/-)"
          value={fmtSigned(analytics.selisih)}
          sub={analytics.selisih >= 0 ? "Target tercapai" : "Di bawah rencana"}
          tone={analytics.selisih >= 0 ? "green" : "red"}
        />
        <StatCard icon={FileCheck2} label="Total Laporan P-2" value={fmtNum(analytics.count)} sub={periodLabel.split("•")[0]} tone="blue" />
      </section>

      {/* 2 Interactive Charts */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Chart 1: Bar Chart Ra vs Ri */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex-wrap">
            <CardTitle>Perbandingan Rencana (Ra) vs Realisasi (Ri)</CardTitle>
            <Segmented<"JALUR" | "HARIAN">
              value={barMode}
              onChange={setBarMode}
              options={[
                { value: "JALUR", label: "Per Jalur Produksi" },
                { value: "HARIAN", label: "Per Hari (Kam–Rab)" },
              ]}
            />
          </CardHeader>
          <CardBody>
            <div className="h-76 w-full" role="img" aria-label="Diagram batang rencana versus realisasi produksi">
              {barData.length > 0 && barData.some((d) => d.Rencana > 0 || d.Realisasi > 0) ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={barData} margin={{ top: 28, right: 10, left: -12, bottom: 0 }} barGap={4}>
                    <CartesianGrid vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#E2E8F0" }} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      domain={[0, (dataMax: number) => Math.ceil((dataMax || 1) * 1.18)]}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      tickFormatter={(v) => fmtNum(v)}
                    />
                    <Tooltip
                      cursor={{ fill: "#F1F5F9" }}
                      formatter={(v) => `${fmtNum(Number(v))} btg`}
                      contentStyle={{ borderRadius: 6, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }}
                    />
                    <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Rencana" name="Rencana (Ra)" fill="#94A3B8" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                      <LabelList dataKey="Rencana" content={renderBarNumLabel("#475569")} />
                    </Bar>
                    <Bar dataKey="Realisasi" name="Realisasi (Ri)" fill="#0D9488" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                      <LabelList dataKey="Realisasi" content={renderBarNumLabel("#0F172A")} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
                  <span>Belum ada data produksi pada periode terpilih.</span>
                  {activeWeek !== "ALL" ? (
                    <Button variant="soft" size="sm" onClick={() => { setSelectedWeek("ALL"); setFilterDate(""); }}>
                      Tampilkan Semua Minggu (All-Time)
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Chart 2: Donut / Pie Chart Kategori & Status Approval + Center Total & HTML Legend */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex-wrap">
            <CardTitle>Proporsi Produksi P-2</CardTitle>
            <Segmented<"KATEGORI" | "STATUS">
              value={pieMode}
              onChange={setPieMode}
              options={[
                { value: "KATEGORI", label: "Kategori Produk" },
                { value: "STATUS", label: "Status Approval" },
              ]}
            />
          </CardHeader>
          <CardBody className="flex flex-col gap-3">
            <div className="relative h-56 w-full" role="img" aria-label="Diagram lingkaran proporsi produksi">
              {pieData.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={88}
                        paddingAngle={2}
                        label={renderDonutPct}
                        labelLine={false}
                        isAnimationActive={false}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) => `${fmtNum(Number(v))} ${pieMode === "KATEGORI" ? "btg" : "log"}`}
                        contentStyle={{ borderRadius: 6, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {pieMode === "KATEGORI" ? "TOTAL REALISASI" : "TOTAL LAPORAN"}
                    </span>
                    <span className="num text-lg font-bold leading-tight text-slate-900">
                      {fmtNum(pieTotal)} {pieMode === "KATEGORI" ? "btg" : "log"}
                    </span>
                    <span className="num text-[11px] font-medium text-teal-700">Capaian {fmtPct(analytics.pct)}</span>
                  </div>
                </>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data pada periode ini.</div>
              )}
            </div>
            {pieData.length > 0 ? (
              <div className="grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-2 sm:grid-cols-2">
                {pieData.map((item) => {
                  const pct = safeDiv(item.value, pieTotal) * 100;
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px]">
                      <span className="flex items-center gap-1.5 truncate font-semibold text-navy">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="num shrink-0 font-bold text-slate-900">
                        {fmtNum(item.value)} <span className="font-semibold text-[#0E7490]">({fmtPct(pct)})</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </CardBody>
        </Card>
      </section>

      {/* Tabel Ringkasan Log Produksi P-2 Harian Terbaru */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Ringkasan Log Produksi P-2 Harian Terbaru</CardTitle>
            <p className="mt-0.5 text-xs text-muted">
              Menampilkan inputan langsung dari modul Produksi P2 dan BA ({periodLabel}).
            </p>
          </div>
          <Badge tone="navy" className="num">{fmtNum(analytics.recentLogs.length)} baris</Badge>
        </CardHeader>
        <div className="overflow-x-auto">
          {analytics.recentLogs.length === 0 ? (
            <EmptyState icon={<Factory className="size-8" />} title="Belum ada log produksi pada periode ini" hint="Pilih 'Semua Minggu (All-Time)' atau minggu yang memiliki data." />
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[11px] uppercase text-muted">
                  <th className="px-3 py-2 text-left font-bold">Tanggal</th>
                  <th className="px-2 py-2 text-left font-bold">Jalur</th>
                  <th className="px-2 py-2 text-left font-bold">Pelanggan &amp; Proyek</th>
                  <th className="px-2 py-2 text-left font-bold">Type Produk</th>
                  <th className="px-2 py-2 text-right font-bold">Ra</th>
                  <th className="px-2 py-2 text-right font-bold">Ri</th>
                  <th className="px-2 py-2 text-right font-bold">+/-</th>
                  <th className="px-3 py-2 text-left font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {analytics.recentLogs.slice(0, 60).map((l) => {
                  const it = analytics.itemMap.get(l.order_item_id);
                  const ord = it ? analytics.orderMap.get(it.order_id) : undefined;
                  return (
                    <tr key={l.id} className="border-b border-line/60 hover:bg-hover">
                      <td className="num whitespace-nowrap px-3 py-2">{dayName(l.tanggal).slice(0, 3)}, {fmtDate(l.tanggal)}</td>
                      <td className="px-2 py-2"><Badge tone="navy" className="num">{l.jalur}</Badge></td>
                      <td className="max-w-xs px-2 py-2">
                        <div className="truncate font-semibold text-ink">{ord?.pelanggan ?? "–"}</div>
                        <div className="truncate text-[10px] text-muted">{ord?.proyek ?? "–"}</div>
                      </td>
                      <td className="num px-2 py-2 font-medium text-navy">{it?.type_produk ?? "–"}</td>
                      <td className="num px-2 py-2 text-right">{fmtNum(l.ra_rencana)}</td>
                      <td className="num px-2 py-2 text-right font-bold">{fmtNum(l.ri_realisasi)}</td>
                      <td className={cn("num px-2 py-2 text-right font-bold", l.selisih < 0 ? "text-alert" : "text-ok")}>
                        {fmtSigned(l.selisih)}
                      </td>
                      <td className="px-3 py-2">
                        {l.status_approval === "DISETUJUI" ? (
                          <Badge tone="green"><CheckCircle2 className="size-3" /> DISETUJUI</Badge>
                        ) : l.status_approval === "DIPERIKSA" ? (
                          <Badge tone="blue"><ClipboardCheck className="size-3" /> DIPERIKSA</Badge>
                        ) : (
                          <Badge tone="amber">DRAFT</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
