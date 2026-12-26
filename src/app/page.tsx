"use client";
import * as React from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Boxes, Coins, Factory, Layers, Package, TrendingUp } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, SyncPill } from "@/components/controls";
import { Badge, Card, CardBody, CardHeader, CardTitle, PageHeader, Segmented } from "@/components/ui/ui";
import { dayMonthShort, fmtNum, fmtPct, fmtRp, safeDiv } from "@/lib/format";
import { KATEGORI_LABEL } from "@/lib/wika";
import { getWikaWeekForDate } from "@/lib/wika-calendar";
import type { KategoriSheet, StatusApproval } from "@/lib/types";

const PIE_KAT_COLORS: Record<KategoriSheet, string> = {
  TP_BULAT: "#0077C8",
  TP_KOTAK: "#0B1F3A",
  TL: "#10B981",
  PRACETAK: "#D97706",
};

const PIE_STATUS_COLORS: Record<StatusApproval, string> = {
  DISETUJUI: "#10B981",
  DIPERIKSA: "#0077C8",
  DRAFT: "#D97706",
};

const STATUS_LABEL: Record<StatusApproval, string> = {
  DISETUJUI: "Disetujui",
  DIPERIKSA: "Diperiksa",
  DRAFT: "Draft",
};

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

export default function OverallPlantDashboardPage() {
  const { snap, loading, error } = useData();
  const [period, setPeriod] = React.useState<"ALL" | "2026" | "2027">("ALL");
  const [pieMode, setPieMode] = React.useState<"KATEGORI" | "STATUS">("KATEGORI");
  const [matGroup, setMatGroup] = React.useState<MatGroup>("TOP");

  const data = React.useMemo(() => {
    if (!snap) return null;

    const orderMap = new Map(snap.orders.map((o) => [o.id, o]));
    const itemMap = new Map(snap.order_items.map((i) => [i.id, i]));

    // Filter production & distribution logs by period
    const prodLogs = snap.production_logs.filter((l) => (period === "ALL" ? true : l.tanggal.startsWith(period)));
    const distLogs = snap.distribution_logs.filter((l) => (period === "ALL" ? true : l.tanggal.startsWith(period)));

    // 1. Line Chart: Rencana vs Realisasi across weeks (or dates if only 1 week exists)
    const byWeek = new Map<string, { sortKey: string; label: string; Rencana: number; Realisasi: number }>();
    const byDate = new Map<string, { sortKey: string; label: string; Rencana: number; Realisasi: number }>();
    const byKat: Record<KategoriSheet, number> = { TP_KOTAK: 0, TP_BULAT: 0, TL: 0, PRACETAK: 0 };
    const byStatus: Record<StatusApproval, number> = { DISETUJUI: 0, DIPERIKSA: 0, DRAFT: 0 };

    let totalRa = 0;
    let totalRi = 0;

    for (const l of prodLogs) {
      const ra = l.ra_rencana > 0 ? l.ra_rencana : l.ri_realisasi || 0;
      const ri = l.ri_realisasi || 0;
      totalRa += ra;
      totalRi += ri;

      const wk = getWikaWeekForDate(l.tanggal);
      const wKey = `${wk.year}-${String(wk.weekNumber).padStart(2, "0")}`;
      const curW = byWeek.get(wKey) ?? { sortKey: wKey, label: `MG ${wk.weekNumber}/${String(wk.year).slice(2)}`, Rencana: 0, Realisasi: 0 };
      curW.Rencana += ra;
      curW.Realisasi += ri;
      byWeek.set(wKey, curW);

      const curD = byDate.get(l.tanggal) ?? { sortKey: l.tanggal, label: dayMonthShort(l.tanggal).replace(/ \w{3}$/, ""), Rencana: 0, Realisasi: 0 };
      curD.Rencana += ra;
      curD.Realisasi += ri;
      byDate.set(l.tanggal, curD);

      const it = itemMap.get(l.order_item_id);
      const ord = it ? orderMap.get(it.order_id) : undefined;
      if (ord) byKat[ord.kategori_sheet] = (byKat[ord.kategori_sheet] ?? 0) + ri;
      byStatus[l.status_approval] = (byStatus[l.status_approval] ?? 0) + 1;
    }

    // If multiple weeks exist show weekly trend, otherwise show daily progression trend
    const trendSource = byWeek.size >= 2 ? byWeek : byDate;
    const lineData = Array.from(trendSource.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    // 2. Pie Chart: Proporsi Produksi P-2 (Overall)
    // Include baseline historical production if prodLogs is sparse so pie always reflects full plant scale
    const katPie = (["TP_KOTAK", "TP_BULAT", "TL", "PRACETAK"] as KategoriSheet[])
      .map((k) => ({ name: KATEGORI_LABEL[k], value: byKat[k], color: PIE_KAT_COLORS[k] }))
      .filter((x) => x.value > 0);
    const statusPie = (["DISETUJUI", "DIPERIKSA", "DRAFT"] as StatusApproval[])
      .map((s) => ({ name: STATUS_LABEL[s], value: byStatus[s], color: PIE_STATUS_COLORS[s] }))
      .filter((x) => x.value > 0);

    // 3. Bar Chart: Ketersediaan Stok Material (MATGIS)
    const matItems = (snap.inventory_items ?? []).filter((i) => i.kategori === "MATERIAL");
    const matNet = new Map<string, number>();
    const matOutTotal = new Map<string, number>();
    const matOutDays = new Map<string, Set<string>>();

    for (const tx of snap.inventory_transactions ?? []) {
      matNet.set(tx.item_id, (matNet.get(tx.item_id) ?? 0) + (tx.pendatangan || 0) - (tx.pemakaian || 0));
      if (tx.pemakaian > 0) {
        matOutTotal.set(tx.item_id, (matOutTotal.get(tx.item_id) ?? 0) + tx.pemakaian);
        const s = matOutDays.get(tx.item_id) ?? new Set<string>();
        s.add(tx.tanggal);
        matOutDays.set(tx.item_id, s);
      }
    }

    let totalMatValueRp = 0;
    let kritisMatCount = 0;
    const allMaterials = matItems.map((it) => {
      const saldo = Math.max(0, Math.round(((it.stok_awal || 0) + (matNet.get(it.id) ?? 0)) * 100) / 100);
      const daysUsed = matOutDays.get(it.id)?.size ?? 0;
      const avgOut = daysUsed > 0 ? (matOutTotal.get(it.id) ?? 0) / daysUsed : 0;
      const umur = avgOut > 0 ? saldo / avgOut : null;
      const isKritis = saldo <= 0 || (umur !== null && umur < 5);
      if (isKritis) kritisMatCount++;
      const valRp = saldo * (it.harga_satuan || 0);
      totalMatValueRp += valRp;
      return {
        id: it.id,
        shortName: it.nama_item.length > 20 ? `${it.nama_item.slice(0, 19)}…` : it.nama_item,
        fullName: it.nama_item,
        satuan: it.satuan,
        saldo,
        umur,
        isKritis,
        group: classifyMatGroup(it.nama_item),
        valRp,
      };
    });

    // 4. Stock Aktif & Stock Titipan Produk Jadi + Nilai Total Rupiah Keseluruhan Pabrik
    const prodByItem = new Map<string, number>();
    const distByItem = new Map<string, number>();
    const titipDistByItem = new Map<string, number>();
    const titipAwalByItem = new Map<string, number>();
    const titipNilaiByItem = new Map<string, number>();

    for (const l of prodLogs) prodByItem.set(l.order_item_id, (prodByItem.get(l.order_item_id) ?? 0) + (l.ri_realisasi || 0));
    for (const l of distLogs) {
      distByItem.set(l.order_item_id, (distByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      if (l.jenis_stok === "TITIPAN") {
        titipDistByItem.set(l.order_item_id, (titipDistByItem.get(l.order_item_id) ?? 0) + (l.qty_batang || 0));
      }
    }
    for (const t of snap.stock_titipan) {
      titipAwalByItem.set(t.order_item_id, (titipAwalByItem.get(t.order_item_id) ?? 0) + (t.qty_awal || 0));
      if (t.nilai_rp && t.nilai_rp > 0) {
        titipNilaiByItem.set(t.order_item_id, (titipNilaiByItem.get(t.order_item_id) ?? 0) + t.nilai_rp);
      }
    }

    let totalStockAktif = 0;
    let totalStockTitipan = 0;
    let totalProdukValueRp = 0;

    for (const it of snap.order_items) {
      const ord = orderMap.get(it.order_id);
      if (!ord) continue;
      const prodIni = (it.prod_sd_minggu_lalu || 0) + (prodByItem.get(it.id) ?? 0);
      const distIni = (it.dist_sd_minggu_lalu || 0) + (distByItem.get(it.id) ?? 0);
      const titipan = Math.max(0, (titipAwalByItem.get(it.id) ?? 0) - (titipDistByItem.get(it.id) ?? 0));
      const aktif = Math.max(0, prodIni - distIni - titipan);
      totalStockAktif += aktif;
      totalStockTitipan += titipan;

      const unitPrice = it.harga_satuan && it.harga_satuan > 0 ? it.harga_satuan : EST_UNIT_PRICE[ord.kategori_sheet];
      const titipVal = titipNilaiByItem.get(it.id) ?? titipan * unitPrice;
      totalProdukValueRp += aktif * unitPrice + titipVal;
    }

    const totalPlantValueRp = Math.round(totalProdukValueRp + totalMatValueRp);
    const stockPie = [
      { name: "Stock Aktif (Yard)", value: totalStockAktif, color: "#0077C8" },
      { name: "Stock Titipan (BAT)", value: totalStockTitipan, color: "#D97706" },
    ].filter((x) => x.value > 0);

    return {
      totalRa,
      totalRi,
      pctProd: safeDiv(totalRi, totalRa) * 100,
      lineData,
      katPie,
      statusPie,
      allMaterials,
      kritisMatCount,
      totalStockAktif,
      totalStockTitipan,
      stockPie,
      totalProdukValueRp: Math.round(totalProdukValueRp),
      totalMatValueRp: Math.round(totalMatValueRp),
      totalPlantValueRp,
    };
  }, [snap, period]);

  const matBarData = React.useMemo(() => {
    if (!data) return [];
    const list =
      matGroup === "TOP"
        ? data.allMaterials
        : data.allMaterials.filter((m) => m.group === matGroup);
    return [...list]
      .sort((a, b) => (a.isKritis === b.isKritis ? b.saldo - a.saldo : a.isKritis ? -1 : 1))
      .slice(0, 10);
  }, [data, matGroup]);

  if (loading && !snap) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-72 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-80 animate-pulse rounded-xl bg-slate-200/70" />)}
        </div>
      </div>
    );
  }
  if (error && !snap) return <div className="rounded-lg border border-alert/30 bg-alert-soft p-4 text-sm text-alert">Gagal memuat data: {error}</div>;
  if (!data) return null;

  const pieData = pieMode === "KATEGORI" ? data.katPie : data.statusPie;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard Monitoring Keseluruhan Pabrik"
        subtitle="Ringkasan agregasi menyeluruh PCP - PSR - PEP (Plant 2F Pasuruan): Produksi, Material Strategis & Valuasi Stockyard."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<"ALL" | "2026" | "2027">
              value={period}
              onChange={setPeriod}
              options={[
                { value: "ALL", label: "Semua Periode" },
                { value: "2026", label: "2026" },
                { value: "2027", label: "2027" },
              ]}
            />
            <SyncPill />
            <ExportButton type="master" label="Export Master (.xlsx)" variant="navy" />
          </div>
        }
      />

      {/* 2x2 Executive Overall Plant Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* CARD 1: Grafik Rencana vs Realisasi (Line Chart) */}
        <Card className="flex flex-col">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="size-4 text-wika" /> Tren Rencana (Ra) vs Realisasi (Ri) Keseluruhan
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                Total Ra: <b className="num text-navy">{fmtNum(data.totalRa)}</b> btg · Total Ri: <b className="num text-ok">{fmtNum(data.totalRi)}</b> btg (<b className="num text-wika-dark">{fmtPct(data.pctProd)}</b>)
              </p>
            </div>
            <Badge tone="blue" className="num">Line Chart</Badge>
          </CardHeader>
          <CardBody className="flex-1">
            <div className="h-72 w-full" role="img" aria-label="Grafik garis rencana versus realisasi produksi keseluruhan">
              {data.lineData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart data={data.lineData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#E2E8F0" }} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => fmtNum(v)} />
                    <Tooltip
                      formatter={(v) => `${fmtNum(Number(v))} btg`}
                      contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }}
                    />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="Rencana" name="Rencana (Ra)" stroke="#0077C8" strokeWidth={2.5} dot={{ r: 4, fill: "#0077C8" }} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="Realisasi" name="Realisasi (Ri)" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4, fill: "#10B981" }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data produksi pada periode terpilih.</div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* CARD 2: Proporsi Produksi P-2 (Pie / Donut Chart) */}
        <Card className="flex flex-col">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Factory className="size-4 text-wika" /> Proporsi Produksi P-2 (Keseluruhan)
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">Distribusi kategori produk &amp; status persetujuan laporan P-2</p>
            </div>
            <Segmented<"KATEGORI" | "STATUS">
              value={pieMode}
              onChange={setPieMode}
              options={[
                { value: "KATEGORI", label: "Kategori Produk" },
                { value: "STATUS", label: "Status Approval" },
              ]}
            />
          </CardHeader>
          <CardBody className="flex-1">
            <div className="h-72 w-full" role="img" aria-label="Diagram donat proporsi produksi P-2 keseluruhan">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius={58}
                      outerRadius={94}
                      paddingAngle={2}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => `${fmtNum(Number(v))} ${pieMode === "KATEGORI" ? "btg" : "log"}`}
                      contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data produksi pada periode ini.</div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* CARD 3: Ketersediaan Stok Material (Bar Chart) */}
        <Card className="flex flex-col">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Boxes className="size-4 text-wika" /> Ketersediaan Stok Material (MATGIS)
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">
                <span className="num font-semibold text-navy">{fmtNum(data.allMaterials.length)}</span> material terdaftar ·{" "}
                <span className={data.kritisMatCount > 0 ? "font-bold text-alert" : "font-semibold text-ok"}>
                  {fmtNum(data.kritisMatCount)} kritis (&lt; 5 hari / habis)
                </span>
              </p>
            </div>
            <Segmented<MatGroup>
              value={matGroup}
              onChange={setMatGroup}
              options={[
                { value: "TOP", label: "Top" },
                { value: "BESI", label: "Besi/Wire" },
                { value: "SEMEN", label: "Semen/Agregat" },
                { value: "PLAT", label: "Plat/Lain" },
              ]}
            />
          </CardHeader>
          <CardBody className="flex-1">
            <div className="h-72 w-full" role="img" aria-label="Diagram batang ketersediaan stok material MATGIS">
              {matBarData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={matBarData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis type="number" tickLine={false} axisLine={{ stroke: "#E2E8F0" }} tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => fmtNum(v)} />
                    <YAxis type="category" dataKey="shortName" width={125} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "#0F172A" }} />
                    <Tooltip
                      formatter={(v, _n, item) => {
                        const p = item?.payload as (typeof matBarData)[number] | undefined;
                        return [`${fmtNum(Number(v))} ${p?.satuan ?? ""}${p?.isKritis ? " (KRITIS)" : ""}`, p?.fullName ?? "Saldo Akhir"];
                      }}
                      contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 11 }}
                    />
                    <Bar dataKey="saldo" name="Saldo Akhir" radius={[0, 4, 4, 0]} maxBarSize={20}>
                      {matBarData.map((entry) => (
                        <Cell key={entry.id} fill={entry.isKritis ? "#D9232E" : "#0077C8"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted">Belum ada data material pada grup ini.</div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* CARD 4: Stock Aktif & Titipan Produk + Nilai Total Rupiah Keseluruhan Pabrik */}
        <Card className="flex flex-col">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Coins className="size-4 text-ok" /> Stock Produk Jadi &amp; Nilai Total Pabrik
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted">Perbandingan Stock Aktif vs Stock Titipan (BAT) &amp; valuasi aset keseluruhan</p>
            </div>
            <Badge tone="green" className="num"><Layers className="size-3" /> {fmtNum(data.totalStockAktif + data.totalStockTitipan)} btg</Badge>
          </CardHeader>
          <CardBody className="flex flex-1 flex-col justify-between gap-3">
            {/* Prominent Total Plant Rupiah Valuation Banner */}
            <div className="rounded-xl border border-navy/15 bg-gradient-to-r from-navy to-wika-dark p-3.5 text-white">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
                Nilai Total Rupiah Keseluruhan Pabrik (Plant 2F)
              </div>
              <div className="num mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">
                {fmtRp(data.totalPlantValueRp)}
              </div>
              <div className="num mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-sky-100/90">
                <span>Produk Jadi: <b>{fmtRp(data.totalProdukValueRp)}</b></span>
                <span>•</span>
                <span>Material MATGIS: <b>{fmtRp(data.totalMatValueRp)}</b></span>
              </div>
            </div>

            {/* Donut Chart Stock Aktif vs Stock Titipan */}
            <div className="grid items-center gap-2 sm:grid-cols-12">
              <div className="h-48 w-full sm:col-span-7" role="img" aria-label="Diagram donat stock aktif versus stock titipan">
                {data.stockPie.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={data.stockPie}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={3}
                      >
                        {data.stockPie.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) => `${fmtNum(Number(v))} btg`}
                        contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", boxShadow: "none", fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center text-xs text-muted">Tidak ada stok tercatat.</div>
                )}
              </div>
              <div className="space-y-2.5 sm:col-span-5">
                <div className="rounded-lg border border-wika/25 bg-wika-soft/50 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-wika-dark">
                    <span className="size-2.5 rounded-full bg-wika" /> Stock Aktif (Yard)
                  </div>
                  <div className="num mt-1 text-lg font-extrabold text-navy">{fmtNum(data.totalStockAktif)} <span className="text-[11px] font-normal text-muted">btg</span></div>
                </div>
                <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                    <Package className="size-3.5 text-amber-600" /> Stock Titipan (BAT)
                  </div>
                  <div className="num mt-1 text-lg font-extrabold text-navy">{fmtNum(data.totalStockTitipan)} <span className="text-[11px] font-normal text-muted">btg</span></div>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
