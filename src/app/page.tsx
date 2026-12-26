"use client";
import * as React from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AlertTriangle, BarChart3, Boxes, Coins, Factory, Package, PieChart as PieIcon, TrendingUp } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, SyncPill } from "@/components/controls";
import { Badge, Card, CardBody, CardHeader, CardTitle, PageHeader, Segmented, Select } from "@/components/ui/ui";
import { dayMonthShort, fmtDate, fmtDec, fmtNum, fmtPct, fmtRp, safeDiv } from "@/lib/format";
import { getWikaWeek, getWikaWeekForDate, getWikaWeeksForYear, SUPPORTED_WIKA_YEARS } from "@/lib/wika-calendar";
import type { KategoriSheet } from "@/lib/types";

// Bright Eggshell-Blue & Industrial Teal Palette for Jalur slices
const JALUR_COLORS = [
  "#0E7490", "#0D9488", "#0284C7", "#14B8A6", "#38BDF8",
  "#F59E0B", "#6366F1", "#EC4899", "#10B981", "#8B5CF6",
];

// Fallback estimasi konservatif harga per batang jika harga_satuan belum diisi pada SPPrB
const EST_UNIT_PRICE: Record<KategoriSheet, number> = {
  TP_BULAT: 4_500_000,
  TP_KOTAK: 3_200_000,
  TL: 2_100_000,
  PRACETAK: 3_800_000,
};

type MatGroup = "TOP" | "BESI" | "SEMEN" | "PLAT";

function classifyMatGroup(name: string): MatGroup {
  const u = name.toUpperCase();
  if (/WIRE|STRAND|SPIRAL|BESI|BAR|BAJA|TULANGAN/.test(u)) return "BESI";
  if (/SEMEN|PASIR|SPLIT|AGREGAT|BATU|COR|ADDITIVE|SIKA|AIR/.test(u)) return "SEMEN";
  return "PLAT";
}

function fmtRpCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace(".", ",")} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(".", ",")} Jt`;
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)} Rb`;
  return `${sign}Rp ${Math.round(abs)}`;
}

function normalizeJalur(raw: string): string {
  const clean = (raw || "Tanpa Jalur").trim();
  const base = clean.split("/")[0]?.trim() || clean;
  if (/^JALUR/i.test(base)) return base;
  return `Jalur ${base}`;
}

interface LineLabelProps {
  x?: string | number;
  y?: string | number;
  value?: string | number | boolean | null;
}

function renderLineValueLabel(props: LineLabelProps) {
  const nx = Number(props.x);
  const ny = Number(props.y);
  const nv = Number(props.value);
  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nv)) return null;
  const isZero = nv === 0;
  return (
    <text
      x={nx}
      y={ny - 11}
      textAnchor="middle"
      fill={isZero ? "#94A3B8" : "#0F172A"}
      stroke="#FFFFFF"
      strokeWidth={3.5}
      paintOrder="stroke"
      fontSize={isZero ? 9.5 : 10.5}
      fontWeight={isZero ? 600 : 700}
    >
      {isZero ? "0" : fmtRpCompact(nv)}
    </text>
  );
}

function fmtTonCompact(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (n >= 100) return `${Math.round(n)}t`;
  if (n >= 10) return `${Number(n.toFixed(1))}t`;
  return `${Number(n.toFixed(1))}t`;
}

interface BarLabelProps {
  x?: string | number;
  y?: string | number;
  width?: string | number;
  value?: string | number | boolean | null;
  index?: number;
}

function renderIntBarLabel(color: string) {
  return function IntBarLabel(props: BarLabelProps) {
    const nx = Number(props.x);
    const ny = Number(props.y);
    const nw = Number(props.width);
    const nv = Number(props.value);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || !Number.isFinite(nv) || nv <= 0) return null;
    return (
      <text
        x={nx + nw / 2}
        y={ny - 6}
        textAnchor="middle"
        fill={color}
        fontSize={10.5}
        fontWeight={600}
      >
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

function renderDonutSlicePct(props: PieSliceLabelProps) {
  const { cx = 0, cy = 0, midAngle = 0, innerRadius = 0, outerRadius = 0, percent = 0 } = props;
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.52;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="#FFFFFF"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={10.5}
      fontWeight={700}
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
}

export default function OverallPlantDashboardPage() {
  const { snap, loading, error } = useData();

  // Global WIKA Calendar Week selector (MG 1–48 + ALL) — shared by Charts 1, 2, 3, 5 (NOT Chart 4 Material)
  const [selectedYear, setSelectedYear] = React.useState<number>(2026);
  const [selectedWeek, setSelectedWeek] = React.useState<string>("AUTO");
  const [chart2Day, setChart2Day] = React.useState<string>("ALL");
  const [matGroup, setMatGroup] = React.useState<MatGroup>("TOP");

  const wikaWeeks = React.useMemo(() => getWikaWeeksForYear(selectedYear), [selectedYear]);

  // Resolve initial AUTO week only once to the latest week with P-2 data; never override explicit "ALL" or specific week
  const effectiveWeek = React.useMemo(() => {
    if (selectedWeek !== "AUTO") return selectedWeek;
    if (!snap?.production_logs.length) return "ALL";
    let latestIso = "";
    for (const l of snap.production_logs) {
      if (l.tanggal > latestIso) latestIso = l.tanggal;
    }
    if (!latestIso) return "ALL";
    const wk = getWikaWeekForDate(latestIso);
    return wk.year === selectedYear ? String(wk.weekNumber) : "ALL";
  }, [selectedWeek, snap?.production_logs, selectedYear]);

  const isAllWeeks = effectiveWeek === "ALL";

  // Reset Chart 2 day drill-down whenever global week changes
  React.useEffect(() => {
    setChart2Day("ALL");
  }, [effectiveWeek, selectedYear]);

  const activeWeekObj = React.useMemo(() => {
    if (isAllWeeks) return null;
    return getWikaWeek(selectedYear, Number(effectiveWeek));
  }, [isAllWeeks, effectiveWeek, selectedYear]);

  const periodBadgeLabel = isAllWeeks
    ? "Semua Minggu (All-Time)"
    : activeWeekObj
      ? `MG ${activeWeekObj.weekNumber} / ${activeWeekObj.year}`
      : `MG ${effectiveWeek} / ${selectedYear}`;

  const data = React.useMemo(() => {
    if (!snap) return null;

    const orderMap = new Map(snap.orders.map((o) => [o.id, o]));
    const itemMap = new Map(snap.order_items.map((i) => [i.id, i]));
    const baselineStart = snap.meta.week_start || "2026-11-19";

    const getUnitPrice = (orderItemId: string): number => {
      const it = itemMap.get(orderItemId);
      const ord = it ? orderMap.get(it.order_id) : undefined;
      if (it?.harga_satuan && it.harga_satuan > 0) return it.harga_satuan;
      if (ord?.harga_satuan && ord.harga_satuan > 0) return ord.harga_satuan;
      return ord ? EST_UNIT_PRICE[ord.kategori_sheet] : 3_000_000;
    };

    // Filter P-2 logs strictly by global week (when isAllWeeks === true, include ALL production logs across all weeks/years)
    const weekDateSet = activeWeekObj ? new Set(activeWeekObj.dates.map((d) => d.iso)) : null;
    const weekEndIso = activeWeekObj ? activeWeekObj.dates[activeWeekObj.dates.length - 1]?.iso : null;

    const filteredProd = isAllWeeks
      ? snap.production_logs
      : snap.production_logs.filter((l) => {
          if (weekDateSet && weekDateSet.has(l.tanggal)) return true;
          return l.tahun === selectedYear && l.minggu_ke === Number(effectiveWeek);
        });

    // Available dates inside filtered P-2 logs (for Chart 2 per-day dropdown)
    const availableDays = Array.from(new Set(filteredProd.map((l) => l.tanggal))).sort();

    // =========================================================================
    // CHART 1: Produktivitas Harian terhadap Nilai Rupiah (Line Chart)
    // =========================================================================
    let lineData: { sortKey: string; label: string; rupiah: number; ri: number; ra: number }[] = [];
    let allWeeksCount = 0;

    if (isAllWeeks) {
      // Combine ALL production logs chronologically across all weeks
      const byDateAll = new Map<string, { sortKey: string; label: string; rupiah: number; ri: number; ra: number }>();
      const byWeekAll = new Map<string, { sortKey: string; label: string; rupiah: number; ri: number; ra: number }>();

      for (const l of filteredProd) {
        const ri = l.ri_realisasi || 0;
        const ra = l.ra_rencana > 0 ? l.ra_rencana : ri;
        const nilai = ri * getUnitPrice(l.order_item_id);

        const curD = byDateAll.get(l.tanggal) ?? {
          sortKey: l.tanggal,
          label: dayMonthShort(l.tanggal),
          rupiah: 0,
          ri: 0,
          ra: 0,
        };
        curD.rupiah += nilai;
        curD.ri += ri;
        curD.ra += ra;
        byDateAll.set(l.tanggal, curD);

        const wk = getWikaWeekForDate(l.tanggal);
        const wKey = `${wk.year}-${String(wk.weekNumber).padStart(2, "0")}`;
        const curW = byWeekAll.get(wKey) ?? {
          sortKey: wKey,
          label: `MG ${wk.weekNumber}/${String(wk.year).slice(2)}`,
          rupiah: 0,
          ri: 0,
          ra: 0,
        };
        curW.rupiah += nilai;
        curW.ri += ri;
        curW.ra += ra;
        byWeekAll.set(wKey, curW);
      }

      allWeeksCount = byWeekAll.size;
      // If data spans multiple weeks with many dates (> 14 points), aggregate cleanly by WIKA Week;
      // otherwise show all active chronological dates across all weeks.
      const source = byWeekAll.size >= 2 && byDateAll.size > 14 ? byWeekAll : byDateAll;
      lineData = Array.from(source.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    } else {
      const byDateWeek = new Map<string, { sortKey: string; label: string; rupiah: number; ri: number; ra: number }>();
      if (activeWeekObj) {
        for (const d of activeWeekObj.dates) {
          byDateWeek.set(d.iso, {
            sortKey: d.iso,
            label: `${d.dayShort} ${d.dateNum} ${d.monthShort}`,
            rupiah: 0,
            ri: 0,
            ra: 0,
          });
        }
      }
      for (const l of filteredProd) {
        const ri = l.ri_realisasi || 0;
        const ra = l.ra_rencana > 0 ? l.ra_rencana : ri;
        const nilai = ri * getUnitPrice(l.order_item_id);
        const cur = byDateWeek.get(l.tanggal) ?? {
          sortKey: l.tanggal,
          label: dayMonthShort(l.tanggal),
          rupiah: 0,
          ri: 0,
          ra: 0,
        };
        cur.rupiah += nilai;
        cur.ri += ri;
        cur.ra += ra;
        byDateWeek.set(l.tanggal, cur);
      }
      lineData = Array.from(byDateWeek.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
      allWeeksCount = 1;
    }

    const totalProdRp = lineData.reduce((s, d) => s + d.rupiah, 0);
    const totalProdRi = lineData.reduce((s, d) => s + d.ri, 0);
    const totalProdRa = lineData.reduce((s, d) => s + d.ra, 0);

    // =========================================================================
    // CHART 2: Persentase Nilai Rupiah per Jalur (Pie / Donut Chart)
    // =========================================================================
    const jalurRpMap = new Map<string, { name: string; value: number; ri: number }>();
    const prodForChart2 = chart2Day === "ALL" ? filteredProd : filteredProd.filter((l) => l.tanggal === chart2Day);
    for (const l of prodForChart2) {
      const j = normalizeJalur(l.jalur);
      const ri = l.ri_realisasi || 0;
      const nilai = ri * getUnitPrice(l.order_item_id);
      const cur = jalurRpMap.get(j) ?? { name: j, value: 0, ri: 0 };
      cur.value += nilai;
      cur.ri += ri;
      jalurRpMap.set(j, cur);
    }
    const totalJalurRp = Array.from(jalurRpMap.values()).reduce((s, x) => s + x.value, 0);
    const totalJalurRi = Array.from(jalurRpMap.values()).reduce((s, x) => s + x.ri, 0);
    const jalurPie = Array.from(jalurRpMap.values())
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((x, idx) => ({
        ...x,
        pct: safeDiv(x.value, totalJalurRp) * 100,
        color: JALUR_COLORS[idx % JALUR_COLORS.length],
      }));

    // =========================================================================
    // CHART 3: Rencana (Ra) vs Realisasi (Ri) per Jalur (Grouped Bar Chart)
    // =========================================================================
    const jalurBarMap = new Map<string, { jalur: string; Rencana: number; Realisasi: number }>();
    for (const l of filteredProd) {
      const j = normalizeJalur(l.jalur);
      const ri = l.ri_realisasi || 0;
      const ra = l.ra_rencana > 0 ? l.ra_rencana : ri;
      const cur = jalurBarMap.get(j) ?? { jalur: j, Rencana: 0, Realisasi: 0 };
      cur.Rencana += ra;
      cur.Realisasi += ri;
      jalurBarMap.set(j, cur);
    }
    const jalurBar = Array.from(jalurBarMap.values())
      .sort((a, b) => a.jalur.localeCompare(b.jalur, "id", { numeric: true }))
      .map((x) => ({
        ...x,
        pct: safeDiv(x.Realisasi, x.Rencana) * 100,
      }));

    // =========================================================================
    // CHART 4: Ketersediaan Stok Material vs Titik Minimal (KUMULATIF REAL-TIME)
    // Sengaja TIDAK terpengaruh filter Minggu WIKA.
    // =========================================================================
    const matItems = (snap.inventory_items ?? []).filter((i) => i.kategori === "MATERIAL");
    const matNet = new Map<string, number>();
    for (const tx of snap.inventory_transactions ?? []) {
      matNet.set(tx.item_id, (matNet.get(tx.item_id) ?? 0) + (tx.pendatangan || 0) - (tx.pemakaian || 0));
    }

    let totalMatValueRp = 0;
    let belowMinCount = 0;
    const allMaterials = matItems.map((it) => {
      const isKg = it.satuan.trim().toUpperCase() === "KG";
      const saldoRaw = Math.max(0, Math.round(((it.stok_awal || 0) + (matNet.get(it.id) ?? 0)) * 100) / 100);
      const minRaw =
        it.stok_minimal !== undefined && it.stok_minimal !== null && it.stok_minimal > 0
          ? it.stok_minimal
          : isKg
            ? 50_000
            : 50;

      const displayUnit = isKg ? "Ton" : it.satuan;
      const stokDisplay = isKg ? Math.round((saldoRaw / 1000) * 100) / 100 : saldoRaw;
      const minDisplay = isKg ? Math.round((minRaw / 1000) * 100) / 100 : minRaw;
      const isBelowMin = saldoRaw < minRaw;
      if (isBelowMin) belowMinCount++;

      const valRp = saldoRaw * (it.harga_satuan || 0);
      totalMatValueRp += valRp;

      return {
        id: it.id,
        shortName: it.nama_item.length > 16 ? `${it.nama_item.slice(0, 15)}…` : it.nama_item,
        fullName: it.nama_item,
        satuanAsli: it.satuan,
        displayUnit,
        StokMinimal: minDisplay,
        StokSekarang: stokDisplay,
        saldoRaw,
        minRaw,
        isBelowMin,
        group: classifyMatGroup(it.nama_item),
        valRp,
      };
    });

    // =========================================================================
    // CHART 5: Stock Aktif & Titipan Produk + Nilai Total Rupiah (MENGIKUTI FILTER MINGGU WIKA)
    // =========================================================================
    const includeBaseline = isAllWeeks || !weekEndIso || weekEndIso >= baselineStart;
    const prodLogsForStock = isAllWeeks
      ? snap.production_logs
      : snap.production_logs.filter((l) => !weekEndIso || l.tanggal <= weekEndIso);
    const distLogsForStock = isAllWeeks
      ? snap.distribution_logs
      : snap.distribution_logs.filter((l) => !weekEndIso || l.tanggal <= weekEndIso);
    const titipanForStock = isAllWeeks
      ? snap.stock_titipan
      : snap.stock_titipan.filter((t) => !weekEndIso || t.tanggal_bat <= weekEndIso);

    const prodByItem = new Map<string, number>();
    const distByItem = new Map<string, number>();
    const titipDistByItem = new Map<string, number>();
    const titipAwalByItem = new Map<string, number>();
    const titipNilaiByItem = new Map<string, number>();

    for (const l of prodLogsForStock) {
      prodByItem.set(l.order_item_id, (prodByItem.get(l.order_item_id) ?? 0) + (l.ri_realisasi || 0));
    }
    for (const l of distLogsForStock) {
      distByItem.set(l.order_item_id, (distByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      if (l.jenis_stok === "TITIPAN") {
        titipDistByItem.set(l.order_item_id, (titipDistByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      }
    }
    for (const t of titipanForStock) {
      titipAwalByItem.set(t.order_item_id, (titipAwalByItem.get(t.order_item_id) ?? 0) + (t.qty_awal || 0));
      if (t.nilai_rp && t.nilai_rp > 0) {
        titipNilaiByItem.set(t.order_item_id, (titipNilaiByItem.get(t.order_item_id) ?? 0) + t.nilai_rp);
      }
    }

    let totalStockAktif = 0;
    let totalStockTitipan = 0;
    let totalAktifValueRp = 0;
    let totalTitipanValueRp = 0;

    for (const it of snap.order_items) {
      const ord = orderMap.get(it.order_id);
      if (!ord) continue;
      const baseProd = includeBaseline ? it.prod_sd_minggu_lalu || 0 : 0;
      const baseDist = includeBaseline ? it.dist_sd_minggu_lalu || 0 : 0;
      const prodIni = baseProd + (prodByItem.get(it.id) ?? 0);
      const distIni = baseDist + (distByItem.get(it.id) ?? 0);
      const titipan = Math.max(0, (titipAwalByItem.get(it.id) ?? 0) - (titipDistByItem.get(it.id) ?? 0));
      const aktif = Math.max(0, prodIni - distIni - titipan);
      totalStockAktif += aktif;
      totalStockTitipan += titipan;

      const unitPrice = getUnitPrice(it.id);
      totalAktifValueRp += aktif * unitPrice;
      const titipVal = titipNilaiByItem.get(it.id) ?? titipan * unitPrice;
      totalTitipanValueRp += titipVal;
    }

    const totalStockGabungan = totalStockAktif + totalStockTitipan;
    const totalProdukValueRp = Math.round(totalAktifValueRp + totalTitipanValueRp);
    const totalPlantValueRp = Math.round(totalProdukValueRp + totalMatValueRp);

    const stockPie = [
      {
        name: "Stock Aktif (Yard)",
        value: totalStockAktif,
        rupiah: Math.round(totalAktifValueRp),
        pct: safeDiv(totalStockAktif, totalStockGabungan) * 100,
        color: "#0E7490",
      },
      {
        name: "Stock Titipan (BAT)",
        value: totalStockTitipan,
        rupiah: Math.round(totalTitipanValueRp),
        pct: safeDiv(totalStockTitipan, totalStockGabungan) * 100,
        color: "#F59E0B",
      },
    ].filter((x) => x.value > 0);

    return {
      availableDays,
      allWeeksCount,
      weekEndIso,
      lineData,
      totalProdRp,
      totalProdRi,
      totalProdRa,
      pctProd: safeDiv(totalProdRi, totalProdRa) * 100,
      jalurPie,
      totalJalurRp,
      totalJalurRi,
      jalurBar,
      allMaterials,
      belowMinCount,
      totalStockAktif,
      totalStockTitipan,
      totalStockGabungan,
      totalAktifValueRp: Math.round(totalAktifValueRp),
      totalTitipanValueRp: Math.round(totalTitipanValueRp),
      totalProdukValueRp,
      totalMatValueRp: Math.round(totalMatValueRp),
      totalPlantValueRp,
      stockPie,
    };
  }, [snap, activeWeekObj, isAllWeeks, effectiveWeek, selectedYear, chart2Day]);

  const matBarData = React.useMemo(() => {
    if (!data) return [];
    const list = matGroup === "TOP" ? data.allMaterials : data.allMaterials.filter((m) => m.group === matGroup);
    return [...list]
      .sort((a, b) => (a.isBelowMin === b.isBelowMin ? b.StokSekarang - a.StokSekarang : a.isBelowMin ? -1 : 1))
      .slice(0, 10);
  }, [data, matGroup]);

  if (loading && !snap) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-80 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-80 animate-pulse rounded-xl bg-slate-200/70" />)}
        </div>
      </div>
    );
  }
  if (error && !snap) return <div className="rounded-lg border border-alert/30 bg-alert-soft p-4 text-sm text-alert">Gagal memuat data: {error}</div>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard Monitoring Keseluruhan Pabrik"
        subtitle="PCP - PSR - PEP • Plant 2F Pasuruan — Produktivitas Rupiah P-2, Capaian per Jalur, Ketersediaan Material & Valuasi Stockyard."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SyncPill />
            <ExportButton type="master" label="Export Master (.xlsx)" variant="navy" />
          </div>
        }
      />

      {/* Global WIKA Week Filter Bar (mengendalikan Chart 1, 2, 3, dan 5; Chart 4 Material selalu Kumulatif) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B2E2E8] bg-[#E6F4F5]/90 px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-navy">Filter Minggu WIKA:</span>
          <Select
            aria-label="Pilih Tahun WIKA"
            value={String(selectedYear)}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            disabled={isAllWeeks}
            className="h-9 min-h-9 w-24 border-[#B2E2E8] bg-white text-xs font-bold text-navy disabled:opacity-60"
          >
            {SUPPORTED_WIKA_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </Select>
          <Select
            aria-label="Pilih Minggu WIKA"
            value={effectiveWeek}
            onChange={(e) => setSelectedWeek(e.target.value)}
            className="h-9 min-h-9 min-w-[240px] border-[#B2E2E8] bg-white text-xs font-semibold text-navy"
          >
            <option value="ALL">Semua Minggu (All-Time)</option>
            {wikaWeeks.map((w) => (
              <option key={w.weekNumber} value={String(w.weekNumber)}>
                {w.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="blue" className="num">Ra: {fmtNum(data.totalProdRa)} btg</Badge>
          <Badge tone="green" className="num">Ri: {fmtNum(data.totalProdRi)} btg ({fmtPct(data.pctProd)})</Badge>
          <Badge tone="navy" className="num">Total Stok: {fmtNum(data.totalStockGabungan)} btg</Badge>
        </div>
      </div>

      {/* ROW 1: Chart 1 (Line Chart Produktivitas Rupiah) + Chart 2 (Pie Persentase Rupiah per Jalur) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* CHART 1: Produktivitas Harian terhadap Nilai Rupiah (Line Chart + Always-Visible Data Labels) */}
        <Card className="flex flex-col border-slate-200/90 bg-white/90 backdrop-blur-md lg:col-span-7">
          <CardHeader className="flex-wrap gap-2 bg-[#E6F4F5]/40">
            <div>
              <CardTitle className="flex items-center gap-2 text-navy">
                <TrendingUp className="size-4 text-[#0E7490]" /> Produktivitas Harian terhadap Nilai Rupiah
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                Akumulasi <span className="num font-semibold text-navy">Ri × Harga Satuan SPPrB</span> — Total: <b className="num text-[#0E7490]">{fmtRp(data.totalProdRp)}</b>
              </p>
            </div>
            <Badge tone="blue">
              {isAllWeeks ? `Semua Minggu (${data.allWeeksCount} MG • ${data.lineData.length} Titik)` : periodBadgeLabel}
            </Badge>
          </CardHeader>
          <CardBody className="flex-1">
            <div className="h-80 w-full" role="img" aria-label="Grafik garis produktivitas harian terhadap nilai Rupiah">
              {data.lineData.length > 0 && data.lineData.some((d) => d.rupiah > 0) ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={data.lineData} margin={{ top: 34, right: 28, left: 16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#CBD5E1" }} tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={78}
                      domain={[0, (dataMax: number) => Math.ceil((dataMax || 1) * 1.18)]}
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickFormatter={(v) => fmtRpCompact(Number(v))}
                    />
                    <Tooltip
                      formatter={(val) => [fmtRp(Number(val)), "Nilai Produksi (Ri × Harga)"]}
                      labelFormatter={(lbl, payload) => {
                        const row = payload?.[0]?.payload as { ri?: number; ra?: number } | undefined;
                        return row ? `${lbl} • Ri: ${fmtNum(row.ri ?? 0)} / Ra: ${fmtNum(row.ra ?? 0)} btg` : String(lbl);
                      }}
                      contentStyle={{ borderRadius: 10, border: "1px solid #B2E2E8", backgroundColor: "#FFFFFF", fontSize: 12 }}
                    />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="rupiah"
                      name="Nilai Produksi (Rp)"
                      stroke="#0E7490"
                      strokeWidth={3}
                      dot={{ r: 4.5, fill: "#0D9488", stroke: "#FFFFFF", strokeWidth: 1.5 }}
                      activeDot={{ r: 6.5, fill: "#0E7490" }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="rupiah" content={renderLineValueLabel} />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">
                  Belum ada data produksi P-2 pada periode yang dipilih.
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* CHART 2: Persentase Nilai Rupiah per Jalur (Pie / Donut Chart — Sinkron Minggu WIKA + Ringkasan Total Stok) */}
        <Card className="flex flex-col border-slate-200/90 bg-white/90 backdrop-blur-md lg:col-span-5">
          <CardHeader className="flex-wrap gap-2 bg-[#E6F4F5]/40">
            <div>
              <CardTitle className="flex items-center gap-2 text-navy">
                <PieIcon className="size-4 text-[#0E7490]" /> Persentase Nilai Rupiah per Jalur
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                {periodBadgeLabel} · Produksi: <b className="num text-navy">{fmtNum(data.totalJalurRi)} btg</b> ({fmtRpCompact(data.totalJalurRp)})
              </p>
            </div>
            <Select
              aria-label="Filter hari untuk Pie Jalur"
              value={chart2Day}
              onChange={(e) => setChart2Day(e.target.value)}
              className="h-8 min-h-8 w-auto border-[#B2E2E8] bg-white px-2 text-[11px] font-semibold text-navy"
            >
              <option value="ALL">Semua Hari ({isAllWeeks ? "All" : `MG ${effectiveWeek}`})</option>
              {data.availableDays.map((iso) => (
                <option key={iso} value={iso}>
                  {fmtDate(iso)}
                </option>
              ))}
            </Select>
          </CardHeader>
          <CardBody className="flex flex-1 flex-col justify-between gap-2.5">
            <div className="relative h-56 w-full" role="img" aria-label="Diagram lingkaran persentase nilai Rupiah per jalur">
              {data.jalurPie.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={data.jalurPie}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={88}
                        paddingAngle={2}
                        label={renderDonutSlicePct}
                        labelLine={false}
                        isAnimationActive={false}
                      >
                        {data.jalurPie.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, _name, item) => {
                          const p = item?.payload as { pct?: number; ri?: number } | undefined;
                          return [`${fmtRp(Number(val))} (${fmtPct(p?.pct ?? 0)}) · ${fmtNum(p?.ri ?? 0)} btg`, String(item?.name ?? "")];
                        }}
                        contentStyle={{ borderRadius: 10, border: "1px solid #B2E2E8", backgroundColor: "#FFFFFF", fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">TOTAL RUPIAH</span>
                    <span className="num text-base font-bold leading-tight text-slate-900 sm:text-lg">{fmtRpCompact(data.totalJalurRp)}</span>
                    <span className="num text-[11px] font-medium text-teal-700">{fmtNum(data.totalJalurRi)} btg</span>
                  </div>
                </>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data jalur pada filter ini.</div>
              )}
            </div>
            {data.jalurPie.length > 0 ? (
              <div className="grid grid-cols-1 gap-1.5 border-t border-slate-100 pt-2 sm:grid-cols-2">
                {data.jalurPie.slice(0, 8).map((j) => (
                  <div key={j.name} className="flex items-center justify-between gap-1.5 rounded-md bg-slate-50 px-2 py-1 text-[11px]">
                    <span className="flex items-center gap-1.5 truncate font-semibold text-navy">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: j.color }} />
                      <span className="truncate">{j.name}</span>
                    </span>
                    <span className="num shrink-0 font-bold text-[#0E7490]">
                      {Math.round(j.pct)}% <span className="font-medium text-slate-500">({fmtRpCompact(j.value)})</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {/* Ringkasan Total Stok (Aktif & Titipan) selaras dengan filter Minggu WIKA */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B2E2E8]/80 bg-[#E6F4F5]/60 px-2.5 py-1.5 text-[11px]">
              <span className="font-semibold text-navy">Stok ({isAllWeeks ? "Keseluruhan" : `MG ${effectiveWeek}`}):</span>
              <div className="num flex flex-wrap items-center gap-2">
                <span className="text-[#0E7490] font-bold">Aktif {fmtNum(data.totalStockAktif)}</span>
                <span className="text-slate-300">|</span>
                <span className="text-amber-700 font-bold">Titipan {fmtNum(data.totalStockTitipan)}</span>
                <span className="text-slate-300">|</span>
                <span className="text-navy font-extrabold">Total {fmtNum(data.totalStockGabungan)} btg</span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ROW 2: Chart 3 (Grouped Bar Ra vs Ri per Jalur) + Chart 4 (Grouped Bar Stok Material vs Titik Minimal — Kumulatif) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* CHART 3: Rencana (Ra) vs Realisasi (Ri) per Jalur (Grouped Bar Chart) */}
        <Card className="flex flex-col border-slate-200/90 bg-white/90 backdrop-blur-md">
          <CardHeader className="flex-wrap gap-2 bg-[#E6F4F5]/40">
            <div>
              <CardTitle className="flex items-center gap-2 text-navy">
                <BarChart3 className="size-4 text-[#0E7490]" /> Rencana (Ra) vs Realisasi (Ri) per Jalur
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                Perbandingan target dan realisasi produksi P-2 tiap jalur ({periodBadgeLabel})
              </p>
            </div>
            <Badge tone="green" className="num">Capaian: {fmtPct(data.pctProd)}</Badge>
          </CardHeader>
          <CardBody className="flex flex-1 flex-col gap-3">
            <div className="h-68 w-full" role="img" aria-label="Diagram batang rencana versus realisasi per jalur produksi">
              {data.jalurBar.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={data.jalurBar} margin={{ top: 28, right: 12, left: -12, bottom: 0 }} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="jalur" tickLine={false} axisLine={{ stroke: "#CBD5E1" }} tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      domain={[0, (dataMax: number) => Math.ceil((dataMax || 1) * 1.18)]}
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickFormatter={(v) => fmtNum(v)}
                    />
                    <Tooltip
                      formatter={(val, name) => [`${fmtNum(Number(val))} btg`, String(name)]}
                      labelFormatter={(lbl, payload) => {
                        const row = payload?.[0]?.payload as { pct?: number } | undefined;
                        return row ? `${lbl} • Capaian ${fmtPct(row.pct ?? 0)}` : String(lbl);
                      }}
                      contentStyle={{ borderRadius: 10, border: "1px solid #B2E2E8", backgroundColor: "#FFFFFF", fontSize: 12 }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Rencana" name="Rencana (Ra)" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                      <LabelList dataKey="Rencana" content={renderIntBarLabel("#475569")} />
                    </Bar>
                    <Bar dataKey="Realisasi" name="Realisasi (Ri)" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                      <LabelList dataKey="Realisasi" content={renderIntBarLabel("#0F172A")} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data jalur pada periode ini.</div>
              )}
            </div>
            {data.jalurBar.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                {data.jalurBar.map((j) => (
                  <span
                    key={j.jalur}
                    className="num inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px]"
                  >
                    <strong className="text-navy">{j.jalur}:</strong>
                    <span className="text-muted">{fmtNum(j.Realisasi)}/{fmtNum(j.Rencana)}</span>
                    <span className={j.pct >= 100 ? "font-bold text-[#0D9488]" : "font-bold text-amber-600"}>
                      ({fmtPct(j.pct)})
                    </span>
                  </span>
                ))}
              </div>
            ) : null}
          </CardBody>
        </Card>

        {/* CHART 4: Ketersediaan Stok Material — Stok Sekarang vs Titik Minimal (KUMULATIF REAL-TIME, TIDAK IKUT FILTER MINGGU) */}
        <Card className="flex flex-col border-slate-200/90 bg-white/90 backdrop-blur-md">
          <CardHeader className="flex-wrap gap-2 bg-[#E6F4F5]/40">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-navy">
                <span className="inline-flex items-center gap-2">
                  <Boxes className="size-4 text-[#0E7490]" /> Ketersediaan Stok Material vs Titik Minimal
                </span>
                <Badge tone="blue" className="text-[10px]">Kumulatif • Real-Time</Badge>
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                Stok aktual MATGIS saat ini (satuan Ton untuk Kg; minimal default 50 Ton)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {data.belowMinCount > 0 ? (
                <Badge tone="red" className="num">
                  <AlertTriangle className="size-3" /> {data.belowMinCount} Di Bawah Minimal
                </Badge>
              ) : (
                <Badge tone="green">Semua Aman</Badge>
              )}
              <Segmented<MatGroup>
                value={matGroup}
                onChange={setMatGroup}
                options={[
                  { value: "TOP", label: "Top" },
                  { value: "BESI", label: "Besi" },
                  { value: "SEMEN", label: "Agregat" },
                  { value: "PLAT", label: "Lainnya" },
                ]}
              />
            </div>
          </CardHeader>
          <CardBody className="flex-1">
            <div className="h-76 w-full" role="img" aria-label="Diagram batang stok material saat ini versus titik minimal">
              {matBarData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={matBarData} margin={{ top: 28, right: 12, left: -6, bottom: 26 }} barGap={3}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis
                      dataKey="shortName"
                      interval={0}
                      angle={-22}
                      textAnchor="end"
                      height={50}
                      tickLine={false}
                      axisLine={{ stroke: "#CBD5E1" }}
                      tick={{ fontSize: 10, fill: "#475569" }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      domain={[0, (dataMax: number) => Math.ceil((dataMax || 1) * 1.18)]}
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickFormatter={(v) => `${fmtNum(v)}`}
                    />
                    <Tooltip
                      formatter={(val, name, item) => {
                        const row = item?.payload as { displayUnit?: string; isBelowMin?: boolean } | undefined;
                        const statusNote = name === "Stok Saat Ini" && row?.isBelowMin ? " — DI BAWAH MINIMAL" : "";
                        return [`${fmtDec(Number(val))} ${row?.displayUnit ?? "Ton"}${statusNote}`, String(name)];
                      }}
                      labelFormatter={(_lbl, payload) => {
                        const row = payload?.[0]?.payload as { fullName?: string } | undefined;
                        return row?.fullName ?? "";
                      }}
                      contentStyle={{ borderRadius: 10, border: "1px solid #B2E2E8", backgroundColor: "#FFFFFF", fontSize: 12 }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="StokMinimal" name="Stok Minimal" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false}>
                      <LabelList
                        dataKey="StokMinimal"
                        content={(props: BarLabelProps) => {
                          const nx = Number(props.x);
                          const ny = Number(props.y);
                          const nw = Number(props.width);
                          const nv = Number(props.value);
                          if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || !Number.isFinite(nv) || nv <= 0) return null;
                          return (
                            <text x={nx + nw / 2} y={ny - 5} textAnchor="middle" fill="#64748B" fontSize={9.5} fontWeight={600}>
                              {fmtTonCompact(nv)}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                    <Bar dataKey="StokSekarang" name="Stok Saat Ini" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false}>
                      {matBarData.map((entry) => (
                        <Cell key={entry.id} fill={entry.isBelowMin ? "#EF4444" : "#0D9488"} />
                      ))}
                      <LabelList
                        dataKey="StokSekarang"
                        content={(props: BarLabelProps) => {
                          const nx = Number(props.x);
                          const ny = Number(props.y);
                          const nw = Number(props.width);
                          const nv = Number(props.value);
                          const row = typeof props.index === "number" ? matBarData[props.index] : undefined;
                          if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || !Number.isFinite(nv)) return null;
                          return (
                            <text
                              x={nx + nw / 2}
                              y={ny - 5}
                              textAnchor="middle"
                              fill={row?.isBelowMin ? "#DC2626" : "#0F172A"}
                              fontSize={10}
                              fontWeight={700}
                            >
                              {fmtTonCompact(nv)}
                            </text>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Tidak ada item material pada kategori ini.</div>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* ROW 3: Chart 5 (Stock Aktif & Titipan Produk + Nilai Total Rupiah Keseluruhan Pabrik — Sinkron Minggu WIKA) */}
      <Card className="border-slate-200/90 bg-white/90 backdrop-blur-md">
        <CardHeader className="flex-wrap gap-2 bg-[#E6F4F5]/40">
          <div>
            <CardTitle className="flex items-center gap-2 text-navy">
              <Package className="size-4 text-[#0E7490]" /> Stock Aktif &amp; Titipan Produk + Nilai Total Rupiah Keseluruhan Pabrik
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted">
              Posisi Stockyard (KORAN) pada <b className="text-navy">{periodBadgeLabel}</b>
              {!isAllWeeks && data.weekEndIso ? ` (s/d ${fmtDate(data.weekEndIso)})` : ""} &amp; valuasi aset PPB Pasuruan (Plant 2F)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="blue">{periodBadgeLabel}</Badge>
            <Badge tone="navy" className="num">
              <Factory className="size-3" /> Total Stok: {fmtNum(data.totalStockGabungan)} btg
            </Badge>
          </div>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
            {/* Left: Prominent Total Plant Valuation Banner & Stock Breakdown */}
            <div className="space-y-3 lg:col-span-7">
              <div className="rounded-xl border border-[#B2E2E8] bg-gradient-to-br from-[#E6F4F5] via-[#F2FAFB] to-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0E7490]">
                    <Coins className="size-4" /> Nilai Total Rupiah Keseluruhan Pabrik ({isAllWeeks ? "Semua Minggu" : `MG ${effectiveWeek}`})
                  </div>
                  <Badge tone="navy" className="num">{fmtNum(data.totalStockGabungan)} btg</Badge>
                </div>
                <div className="num mt-1.5 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
                  {fmtRp(data.totalPlantValueRp)}
                </div>
                <p className="mt-1 text-xs text-muted">
                  Total Produk Jadi: <b className="num text-navy">{fmtRp(data.totalProdukValueRp)}</b> ({fmtNum(data.totalStockAktif)} Aktif + {fmtNum(data.totalStockTitipan)} Titipan) + Material MATGIS: <b className="num text-[#0D9488]">{fmtRp(data.totalMatValueRp)}</b>.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50/90 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <span className="size-2.5 rounded-full bg-[#0E7490]" /> Stok Aktif
                  </div>
                  <div className="num mt-1 text-base font-extrabold text-navy">{fmtNum(data.totalStockAktif)} btg</div>
                  <div className="num text-[11px] font-semibold text-[#0E7490]">{fmtRpCompact(data.totalAktifValueRp)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/90 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <span className="size-2.5 rounded-full bg-amber-500" /> Stok Titipan (BAT)
                  </div>
                  <div className="num mt-1 text-base font-extrabold text-navy">{fmtNum(data.totalStockTitipan)} btg</div>
                  <div className="num text-[11px] font-semibold text-amber-700">{fmtRpCompact(data.totalTitipanValueRp)}</div>
                </div>
                <div className="rounded-lg border border-[#B2E2E8] bg-[#E6F4F5]/60 p-3">
                  <div className="text-[11px] font-bold text-[#0E7490]">Total Stok (Aktif+Titipan)</div>
                  <div className="num mt-1 text-base font-extrabold text-navy">{fmtNum(data.totalStockGabungan)} btg</div>
                  <div className="num text-[11px] font-semibold text-navy">{fmtRpCompact(data.totalProdukValueRp)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/90 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <span className="size-2.5 rounded-full bg-[#0D9488]" /> Material MATGIS
                  </div>
                  <div className="num mt-1 text-base font-extrabold text-navy">{fmtNum(data.allMaterials.length)} item</div>
                  <div className="num text-[11px] font-semibold text-[#0D9488]">{fmtRpCompact(data.totalMatValueRp)}</div>
                </div>
              </div>
            </div>

            {/* Right: Donut Chart Stock Aktif vs Stock Titipan + Center Total Overlay & HTML Legend */}
            <div className="flex flex-col gap-3 lg:col-span-5">
              <div className="relative h-60 w-full" role="img" aria-label="Diagram donat perbandingan stock aktif dan stock titipan produk">
                {data.stockPie.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <PieChart>
                        <Pie
                          data={data.stockPie}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={64}
                          outerRadius={96}
                          paddingAngle={3}
                          label={renderDonutSlicePct}
                          labelLine={false}
                          isAnimationActive={false}
                        >
                          {data.stockPie.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val, _name, item) => {
                            const row = item?.payload as { rupiah?: number } | undefined;
                            return [`${fmtNum(Number(val))} btg (${fmtRp(row?.rupiah ?? 0)})`, String(item?.name ?? "")];
                          }}
                          contentStyle={{ borderRadius: 10, border: "1px solid #B2E2E8", backgroundColor: "#FFFFFF", fontSize: 12 }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">TOTAL STOK</span>
                      <span className="num text-lg font-bold leading-tight text-slate-900">{fmtNum(data.totalStockGabungan)} btg</span>
                      <span className="num text-[11px] font-medium text-teal-700">{fmtRpCompact(data.totalProdukValueRp)}</span>
                    </div>
                  </>
                ) : (
                  <div className="grid h-full place-items-center text-sm text-muted">
                    Belum ada stok produk jadi pada periode {periodBadgeLabel}.
                  </div>
                )}
              </div>
              {data.stockPie.length > 0 ? (
                <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-2">
                  {data.stockPie.map((s) => (
                    <div key={s.name} className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs">
                      <span className="flex items-center gap-2 font-semibold text-navy">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </span>
                      <span className="num font-bold text-slate-900">
                        {fmtNum(s.value)} btg <span className="font-semibold text-[#0E7490]">({fmtPct(s.pct)})</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
