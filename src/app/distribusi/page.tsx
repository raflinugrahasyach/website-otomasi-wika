"use client";
import * as React from "react";
import { AlertTriangle, CheckCheck, Pencil, Plus, Save, Trash2, Truck } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton } from "@/components/controls";
import { WikaWeekPicker } from "@/components/wika-week-picker";
import { NppProgressBanner, NppSearchInput } from "@/components/npp-search-panel";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Combobox, Dialog, EmptyState, Field, Input, NumInput, PageHeader, Segmented, Select, type ComboOption,
} from "@/components/ui/ui";
import { dayName, fmtDate, fmtNum } from "@/lib/format";
import { distributionMatrix, MAX_RIT } from "@/lib/reports";
import { weekOf } from "@/lib/wika";
import { getWikaWeek, getWikaWeekForDate } from "@/lib/wika-calendar";
import type { DistributionLog, JenisStok } from "@/lib/types";
import { cn } from "@/lib/cn";

interface RitItem {
  key: string;
  nomor_rit: number;
  qty: string;
  nopol: string;
}

export default function DistribusiPage() {
  const { snap, computed, dispatch, setMinggu, toast } = useData();

  const [calYear, setCalYear] = React.useState(2026);
  const [calWeek, setCalWeek] = React.useState(44);
  const [viewDate, setViewDate] = React.useState<string | "ALL">("2026-11-19");
  const [nppQuery, setNppQuery] = React.useState("");
  const [tanggal, setTanggal] = React.useState("2026-11-19");
  const [orderId, setOrderId] = React.useState("");
  const [itemId, setItemId] = React.useState("");
  const [jenisStok, setJenisStok] = React.useState<JenisStok>("AKTIF");
  const [nomorBat, setNomorBat] = React.useState("");
  const [keterangan, setKeterangan] = React.useState("");
  const [rits, setRits] = React.useState<RitItem[]>([
    { key: "r1", nomor_rit: 1, qty: "9", nopol: "" },
    { key: "r2", nomor_rit: 2, qty: "9", nopol: "" },
  ]);
  const [submitting, setSubmitting] = React.useState(false);

  // Edit Historical Distribution Log modal state
  const [editingLog, setEditingLog] = React.useState<DistributionLog | null>(null);
  const [editTanggal, setEditTanggal] = React.useState("");
  const [editJenis, setEditJenis] = React.useState<JenisStok>("AKTIF");
  const [editRit, setEditRit] = React.useState("1");
  const [editQty, setEditQty] = React.useState("1");
  const [editBat, setEditBat] = React.useState("");
  const [editNopol, setEditNopol] = React.useState("");
  const [editKet, setEditKet] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  const activeWikaWeek = React.useMemo(() => getWikaWeek(calYear, calWeek), [calYear, calWeek]);

  // Badge counts per date & set of weeks with distribution logs
  const { distCountsByDate, distWeeksWithData } = React.useMemo(() => {
    const counts = new Map<string, number>();
    const weeks = new Set<string>();
    for (const l of snap?.distribution_logs ?? []) {
      counts.set(l.tanggal, (counts.get(l.tanggal) ?? 0) + 1);
      const w = getWikaWeekForDate(l.tanggal);
      weeks.add(`${w.year}-${w.weekNumber}`);
    }
    return { distCountsByDate: counts, distWeeksWithData: weeks };
  }, [snap?.distribution_logs]);

  const orderMap = React.useMemo(() => new Map((snap?.orders ?? []).map((o) => [o.id, o])), [snap]);
  const itemMap = React.useMemo(() => new Map((snap?.order_items ?? []).map((i) => [i.id, i])), [snap]);
  const monMap = React.useMemo(() => new Map((computed?.rows ?? []).map((r) => [r.item.id, r])), [computed]);

  const orderOptions: ComboOption[] = React.useMemo(() => {
    if (!snap) return [];
    return snap.orders.map((o) => ({
      value: o.id,
      label: `${o.no_npp} — ${o.pelanggan}`,
      sub: `${o.no_spprb || "Tanpa SPPrB"} • ${o.proyek}`,
      search: `${o.no_npp} ${o.pelanggan} ${o.no_spprb} ${o.proyek}`,
      right: <Badge tone="blue">{o.kode_klasifikasi}</Badge>,
    }));
  }, [snap]);

  const itemsForOrder = React.useMemo(
    () => (snap?.order_items ?? []).filter((i) => i.order_id === orderId),
    [snap, orderId],
  );

  React.useEffect(() => {
    if (orderId && itemsForOrder.length > 0 && !itemsForOrder.some((i) => i.id === itemId)) {
      setItemId(itemsForOrder[0].id);
    } else if (!orderId) {
      setItemId("");
    }
  }, [orderId, itemsForOrder, itemId]);

  const selectedMon = itemId ? monMap.get(itemId) : undefined;
  const availableAktif = selectedMon?.stockAktif ?? 0;
  const availableTitipan = selectedMon?.stockTitipan ?? 0;
  const available = jenisStok === "AKTIF" ? availableAktif : availableTitipan;

  const batsForItem = React.useMemo(
    () => (snap?.stock_titipan ?? []).filter((t) => t.order_item_id === itemId),
    [snap, itemId],
  );

  React.useEffect(() => {
    if (jenisStok === "TITIPAN" && batsForItem.length > 0 && !batsForItem.some((b) => b.nomor_bat === nomorBat)) {
      setNomorBat(batsForItem[0].nomor_bat);
    }
  }, [jenisStok, batsForItem, nomorBat]);

  const totalBatangInput = rits.reduce((a, r) => a + (Number(r.qty) || 0), 0);
  const totalRitInput = rits.filter((r) => (Number(r.qty) || 0) > 0).length;
  const exceedsStock = Boolean(itemId) && totalBatangInput > available;

  function addRit() {
    const nextNum = rits.length ? Math.max(...rits.map((r) => r.nomor_rit)) + 1 : 1;
    setRits((prev) => [...prev, { key: `r-${Date.now()}-${nextNum}`, nomor_rit: Math.min(30, nextNum), qty: prev[prev.length - 1]?.qty || "8", nopol: "" }]);
  }
  function updateRit(key: string, patch: Partial<RitItem>) {
    setRits((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function removeRit(key: string) {
    setRits((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!itemId) { toast("Pilih Pesanan & Type Produk terlebih dahulu.", "err"); return; }
    const valid = rits.filter((r) => (Number(r.qty) || 0) > 0);
    if (!valid.length) { toast("Masukkan minimal 1 Rit dengan qty > 0.", "err"); return; }
    if (jenisStok === "TITIPAN" && !nomorBat.trim()) {
      toast("Nomor BAT wajib diisi untuk pengiriman Stok Titipan.", "err");
      return;
    }
    setSubmitting(true);
    const w = weekOf(tanggal);
    const ok = await dispatch(
      {
        op: "addDistributionLogs",
        logs: valid.map((r) => ({
          tanggal,
          minggu_ke: w.minggu,
          tahun: w.tahun,
          order_item_id: itemId,
          jenis_stok: jenisStok,
          nomor_rit: r.nomor_rit,
          qty_batang: Number(r.qty),
          nomor_bat: jenisStok === "TITIPAN" ? nomorBat.trim() : null,
          no_polisi_truk: r.nopol.trim() || null,
          keterangan: keterangan.trim() || null,
        })),
      },
      `${valid.length} rit (${fmtNum(totalBatangInput)} btg) tersimpan & memperbarui Stock & Master Monitoring.`,
    );
    setSubmitting(false);
    if (ok) {
      setRits([{ key: `r-${Date.now()}`, nomor_rit: 1, qty: "", nopol: "" }]);
      setKeterangan("");
    }
  }

  const matrix = React.useMemo(() => (snap ? distributionMatrix(snap, tanggal) : { groups: [], totalRit: 0, totalBatang: 0 }), [snap, tanggal]);
  const ritCols = React.useMemo(() => {
    let maxUsed = 12;
    matrix.groups.forEach((g) => g.lines.forEach((l) => l.rits.forEach((_, rn) => { if (rn > maxUsed) maxUsed = rn; })));
    return Array.from({ length: Math.min(MAX_RIT, Math.max(12, maxUsed)) }, (_, i) => i + 1);
  }, [matrix]);

  const dayLogs = React.useMemo(() => {
    const q = nppQuery.trim().toLowerCase();
    const all = snap?.distribution_logs ?? [];
    const filtered = q
      ? all.filter((l) => {
          const it = itemMap.get(l.order_item_id);
          const ord = it ? orderMap.get(it.order_id) : undefined;
          return Boolean(ord && ord.no_npp.toLowerCase().includes(q));
        })
      : viewDate === "ALL"
        ? all.filter((l) => l.tanggal >= activeWikaWeek.startIso && l.tanggal <= activeWikaWeek.endIso)
        : all.filter((l) => l.tanggal === viewDate);
    return filtered.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.nomor_rit - b.nomor_rit);
  }, [snap, nppQuery, itemMap, orderMap, viewDate, activeWikaWeek.startIso, activeWikaWeek.endIso]);

  function openEditLog(l: DistributionLog) {
    setEditingLog(l);
    setEditTanggal(l.tanggal);
    setEditJenis(l.jenis_stok);
    setEditRit(String(l.nomor_rit));
    setEditQty(String(l.qty_batang));
    setEditBat(l.nomor_bat ?? "");
    setEditNopol(l.no_polisi_truk ?? "");
    setEditKet(l.keterangan ?? "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    setSavingEdit(true);
    const ok = await dispatch(
      {
        op: "updateDistributionLog",
        id: editingLog.id,
        patch: {
          tanggal: editTanggal,
          jenis_stok: editJenis,
          nomor_rit: Math.max(1, Math.min(30, Number(editRit) || 1)),
          qty_batang: Math.max(1, Number(editQty) || 1),
          nomor_bat: editJenis === "TITIPAN" ? editBat.trim() || null : null,
          no_polisi_truk: editNopol.trim().toUpperCase() || null,
          keterangan: editKet.trim() || null,
        },
      },
      "Riwayat ritase diperbarui & stok terkalkulasi ulang.",
    );
    setSavingEdit(false);
    if (ok) setEditingLog(null);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Distribusi & Ritase Harian"
        subtitle="Input ritase harian (AKTIF & TITIPAN) yang langsung memotong Stock Aktif / Titipan dan tersinkron ke Google Sheets."
        actions={
          <ExportButton
            type="distribusi"
            tanggal={viewDate !== "ALL" ? viewDate : undefined}
            label="Export Rekap Distribusi (.xlsx)"
          />
        }
      />

      {/* WIKA 48-Week Calendar & Day Picker (2026 & 2027) */}
      <WikaWeekPicker
        year={calYear}
        weekNumber={calWeek}
        selectedDate={viewDate}
        onChangeYear={(y) => {
          setCalYear(y);
          const wk = getWikaWeek(y, calWeek);
          setTanggal(wk.dates[0].iso);
          setViewDate(wk.dates[0].iso);
          setMinggu(weekOf(wk.dates[0].iso).minggu);
        }}
        onChangeWeek={(w) => {
          setCalWeek(w);
          const wk = getWikaWeek(calYear, w);
          setTanggal(wk.dates[0].iso);
          setViewDate(wk.dates[0].iso);
          setMinggu(weekOf(wk.dates[0].iso).minggu);
        }}
        onSelectDate={(isoOrAll) => {
          setViewDate(isoOrAll);
          if (isoOrAll !== "ALL") {
            setTanggal(isoOrAll);
            setMinggu(weekOf(isoOrAll).minggu);
          }
        }}
        countsByDate={distCountsByDate}
        weeksWithData={distWeeksWithData}
        allDaysLabel="Semua Hari (1 Minggu)"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <NppSearchInput value={nppQuery} onChange={setNppQuery} />
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-navy px-3.5 py-2 text-white">
              <div className="flex items-center gap-1.5">
                <Truck className="size-4 text-sky-300" />
                <span className="text-[11px] text-slate-300">{nppQuery || viewDate === "ALL" ? "Total Log:" : "Total Rit:"}</span>
                <span className="num text-sm font-extrabold">{fmtNum(nppQuery || viewDate === "ALL" ? dayLogs.length : matrix.totalRit)} Rit</span>
              </div>
              <span className="h-4 w-px bg-white/20" />
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-300">Terkirim:</span>
                <span className="num text-sm font-extrabold text-emerald-300">
                  {fmtNum(nppQuery || viewDate === "ALL" ? dayLogs.reduce((a, l) => a + l.qty_batang, 0) : matrix.totalBatang)} btg
                </span>
              </div>
            </div>
          </div>
        }
      />

      {/* Ringkasan Progres NPP (otomatis tampil saat user mencari NPP) */}
      <NppProgressBanner query={nppQuery} />

      {/* Fast Ritase Input Interface */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Truck className="size-4 text-wika" /> Input Pengiriman / Ritase — {dayName(tanggal)}, {fmtDate(tanggal)}</CardTitle>
          <Segmented<JenisStok>
            value={jenisStok}
            onChange={setJenisStok}
            options={[
              { value: "AKTIF", label: "STOK AKTIF" },
              { value: "TITIPAN", label: "STOK TITIPAN" },
            ]}
          />
        </CardHeader>
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <Field label="Pesanan (NPP / Pelanggan / Proyek)" className="lg:col-span-2">
                <Combobox options={orderOptions} value={orderId} onChange={setOrderId} placeholder="Cari NPP, Pelanggan, SPPrB, atau Proyek…" />
              </Field>
              <Field label="Type Produk">
                <Select value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={!orderId}>
                  <option value="">{orderId ? "Pilih Type Produk…" : "Pilih pesanan dulu"}</option>
                  {itemsForOrder.map((it) => (
                    <option key={it.id} value={it.id}>{it.type_produk} ({it.kode_sumber_daya})</option>
                  ))}
                </Select>
              </Field>
            </div>

            {itemId ? (
              <div className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-xs",
                exceedsStock ? "border-alert/40 bg-alert-soft text-alert" : "border-line bg-slate-50 text-ink",
              )}>
                <div className="flex flex-wrap items-center gap-4">
                  <span>Stock Aktif Yard: <b className="num text-ok">{fmtNum(availableAktif)} btg</b></span>
                  <span>Stock Titipan (BAT): <b className="num text-warn">{fmtNum(availableTitipan)} btg</b></span>
                  <span>Target SPPrB: <b className="num">{fmtNum(selectedMon?.qty ?? 0)} btg</b></span>
                </div>
                {exceedsStock ? (
                  <span className="inline-flex items-center gap-1 font-bold">
                    <AlertTriangle className="size-4" /> Total kirim ({fmtNum(totalBatangInput)}) melebihi stok {jenisStok.toLowerCase()} tersedia ({fmtNum(available)})!
                  </span>
                ) : null}
              </div>
            ) : null}

            {jenisStok === "TITIPAN" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nomor BAT (wajib untuk Stok Titipan)">
                  {batsForItem.length > 0 ? (
                    <Select value={nomorBat} onChange={(e) => setNomorBat(e.target.value)}>
                      {batsForItem.map((b) => <option key={b.id} value={b.nomor_bat}>{b.nomor_bat} (Qty Awal: {b.qty_awal})</option>)}
                    </Select>
                  ) : (
                    <Input value={nomorBat} onChange={(e) => setNomorBat(e.target.value)} placeholder="Contoh: 029/BAT/1E/11/2026" required />
                  )}
                </Field>
                <Field label="Keterangan (opsional)">
                  <Input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Catatan surat jalan / lokasi bongkar" />
                </Field>
              </div>
            ) : null}

            {/* Interactive Ritase Grid Builder */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-navy">Builder Ritase Truk (Rit 1 – Rit 21+)</span>
                <Button type="button" variant="soft" size="sm" onClick={addRit}><Plus className="size-3.5" /> Tambah Rit</Button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {rits.map((r) => (
                  <div key={r.key} className="flex flex-col gap-2 rounded-md border border-line bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="navy" className="num">Rit {r.nomor_rit}</Badge>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-muted">No. Rit:</span>
                        <input
                          type="number" min={1} max={30} value={r.nomor_rit}
                          onChange={(e) => updateRit(r.key, { nomor_rit: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })}
                          className="num w-11 rounded border border-line bg-surface px-1 py-0.5 text-center text-xs font-bold"
                        />
                        {rits.length > 1 ? (
                          <button type="button" onClick={() => removeRit(r.key)} className="rounded p-1 text-muted hover:bg-alert-soft hover:text-alert" aria-label="Hapus rit">
                            <Trash2 className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumInput value={r.qty} onChange={(e) => updateRit(r.key, { qty: e.target.value })} placeholder="Qty btg" aria-label={`Qty Rit ${r.nomor_rit}`} className="min-h-9" />
                      <Input value={r.nopol} onChange={(e) => updateRit(r.key, { nopol: e.target.value.toUpperCase() })} placeholder="No. Pol" aria-label={`No Polisi Rit ${r.nomor_rit}`} className="num min-h-9 text-xs" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <div className="num text-sm text-navy">
                Ringkasan Input: <b>{fmtNum(totalRitInput)} Rit</b> · <b className="text-wika-dark">{fmtNum(totalBatangInput)} Batang</b> ({jenisStok})
              </div>
              <Button type="submit" disabled={submitting} size="md">
                <CheckCheck className="size-4" /> {submitting ? "Menyimpan…" : "Simpan Realisasi Distribusi"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Daily Distribution Matrix View */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Matriks Rekapitulasi Distribusi Harian — {dayName(tanggal)}, {fmtDate(tanggal)}</CardTitle>
            <p className="mt-0.5 text-xs text-muted">Pesanan &amp; Produk pada baris, Rit 1..{ritCols.length} pada kolom.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue" className="num">{matrix.groups.length} pesanan aktif hari ini</Badge>
            <ExportButton type="distribusi" tanggal={tanggal} label="Download Excel Tanggal Ini" variant="outline" size="sm" />
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          {matrix.groups.length === 0 ? (
            <EmptyState icon={<Truck className="size-8" />} title="Belum ada pengiriman pada tanggal ini" hint="Gunakan formulir di atas untuk mencatat ritase pengiriman." />
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-navy text-white">
                  <th className="sticky left-0 z-10 min-w-[230px] border-r border-white/15 bg-navy px-3 py-2 text-left text-[11px] font-bold uppercase">Pesanan (NPP / Pelanggan / Proyek)</th>
                  <th className="w-14 border-r border-white/15 px-2 py-2 text-center text-[11px] font-bold uppercase">Stok</th>
                  <th className="min-w-[170px] border-r border-white/15 px-2 py-2 text-left text-[11px] font-bold uppercase">Type Produk</th>
                  {ritCols.map((rn) => (
                    <th key={rn} className="num min-w-[38px] border-r border-white/15 px-1.5 py-2 text-center text-[11px] font-bold">R{rn}</th>
                  ))}
                  <th className="num min-w-[68px] border-r border-white/15 bg-wika px-2 py-2 text-right text-[11px] font-bold uppercase">Jumlah</th>
                  <th className="num min-w-[68px] bg-wika-dark px-2 py-2 text-right text-[11px] font-bold uppercase">Total Rit</th>
                </tr>
              </thead>
              <tbody>
                {matrix.groups.map((g) =>
                  g.lines.map((line, li) => {
                    const stoks = new Set<string>();
                    let rowQty = 0;
                    let rowRits = 0;
                    line.rits.forEach((arr) => {
                      const s = arr.reduce((a, b) => a + b.qty, 0);
                      if (s > 0) { rowQty += s; rowRits++; }
                      arr.forEach((a) => stoks.add(a.stok));
                    });
                    const isTitipan = stoks.has("TITIPAN");
                    return (
                      <tr key={`${g.order.id}-${line.item.id}`} className="border-b border-line hover:bg-hover">
                        {li === 0 ? (
                          <td rowSpan={g.lines.length} className="sticky left-0 z-10 border-r border-line bg-surface px-3 py-2 align-top">
                            <div className="num font-bold text-navy">{g.order.no_npp}</div>
                            <div className="font-semibold text-ink">{g.order.pelanggan}</div>
                            <div className="num text-[10px] text-muted">{g.order.no_spprb}</div>
                            <div className="line-clamp-2 text-[10px] text-muted">{g.order.proyek}</div>
                          </td>
                        ) : null}
                        <td className="border-r border-line px-2 py-2 text-center">
                          <Badge tone={isTitipan ? "amber" : "green"}>{isTitipan ? "T" : "A"}</Badge>
                        </td>
                        <td className="num border-r border-line px-2 py-2 text-[11px] font-medium">{line.item.type_produk}</td>
                        {ritCols.map((rn) => {
                          const cell = line.rits.get(rn);
                          const sum = cell ? cell.reduce((a, b) => a + b.qty, 0) : 0;
                          return (
                            <td key={rn} className={cn("num border-r border-line/70 px-1.5 py-2 text-right", sum > 0 ? "bg-wika-soft/40 font-semibold text-navy" : "text-slate-300")}>
                              {sum > 0 ? fmtNum(sum) : "–"}
                            </td>
                          );
                        })}
                        <td className="num border-r border-line bg-slate-50 px-2 py-2 text-right font-bold text-navy">{fmtNum(rowQty)}</td>
                        <td className="num bg-slate-50 px-2 py-2 text-right font-semibold text-wika-dark">{fmtNum(rowRits)}</td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Historical Distribution Log Table with Direct Edit & Delete */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Riwayat Log Ritase ({dayName(tanggal)}, {fmtDate(tanggal)})</CardTitle>
            <p className="mt-0.5 text-xs text-muted">Edit atau hapus log ritase secara langsung — Stock Aktif, Titipan, dan Google Sheets otomatis diperbarui.</p>
          </div>
          <Badge tone="outline" className="num">{fmtNum(dayLogs.length)} entri rit</Badge>
        </CardHeader>
        <div className="overflow-x-auto">
          {dayLogs.length === 0 ? (
            <EmptyState icon={<Truck className="size-7" />} title="Tidak ada log ritase pada tanggal ini" />
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[11px] uppercase text-muted">
                  <th className="px-3 py-2 text-center font-bold">Rit</th>
                  <th className="px-3 py-2 text-left font-bold">Pesanan / Proyek</th>
                  <th className="px-3 py-2 text-left font-bold">Type Produk</th>
                  <th className="px-2 py-2 text-center font-bold">Stok</th>
                  <th className="px-3 py-2 text-right font-bold">Qty (btg)</th>
                  <th className="px-3 py-2 text-left font-bold">No. Pol / BAT</th>
                  <th className="px-3 py-2 text-left font-bold">Keterangan</th>
                  <th className="w-20 px-2 py-2 text-center font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {dayLogs.map((l) => {
                  const it = itemMap.get(l.order_item_id);
                  const ord = it ? orderMap.get(it.order_id) : undefined;
                  return (
                    <tr key={l.id} className="border-b border-line/60 hover:bg-hover">
                      <td className="num px-3 py-2 text-center font-bold text-navy">R{l.nomor_rit}</td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-ink">{ord?.pelanggan ?? "–"}</div>
                        <div className="num text-[10px] text-muted">{ord?.no_npp ?? "–"} • {ord?.no_spprb || ""}</div>
                      </td>
                      <td className="num px-3 py-2 text-[11px] font-medium">{it?.type_produk ?? "–"}</td>
                      <td className="px-2 py-2 text-center">
                        <Badge tone={l.jenis_stok === "TITIPAN" ? "amber" : "green"}>{l.jenis_stok}</Badge>
                      </td>
                      <td className="num px-3 py-2 text-right font-bold text-navy">{fmtNum(l.qty_batang)}</td>
                      <td className="num px-3 py-2 text-[11px] text-muted">
                        {[l.no_polisi_truk, l.nomor_bat].filter(Boolean).join(" • ") || "–"}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-muted">{l.keterangan ?? "–"}</td>
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditLog(l)}
                            className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
                            title="Edit ritase"
                            aria-label="Edit ritase"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Hapus Rit #${l.nomor_rit} (${l.qty_batang} btg) tanggal ${fmtDate(l.tanggal)}?`)) {
                                dispatch({ op: "deleteDistributionLogs", ids: [l.id] }, "Log ritase dihapus & stok diperbarui.");
                              }
                            }}
                            className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
                            title="Hapus ritase"
                            aria-label="Hapus ritase"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Modal: Edit Historical Distribution Log */}
      <Dialog
        open={Boolean(editingLog)}
        onOpenChange={(o) => !o && setEditingLog(null)}
        title="Edit Log Distribusi & Ritase"
        description="Koreksi data pengiriman harian langsung dari web."
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal">
              <Input type="date" value={editTanggal} onChange={(e) => setEditTanggal(e.target.value)} required />
            </Field>
            <Field label="Jenis Stok">
              <Select value={editJenis} onChange={(e) => setEditJenis(e.target.value as JenisStok)}>
                <option value="AKTIF">STOK AKTIF</option>
                <option value="TITIPAN">STOK TITIPAN</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Nomor Rit">
              <NumInput min={1} max={30} value={editRit} onChange={(e) => setEditRit(e.target.value)} required />
            </Field>
            <Field label="Qty Batang">
              <NumInput min={1} value={editQty} onChange={(e) => setEditQty(e.target.value)} required />
            </Field>
            <Field label="No. Polisi Truk">
              <Input value={editNopol} onChange={(e) => setEditNopol(e.target.value.toUpperCase())} className="num" placeholder="L 1234 AB" />
            </Field>
          </div>
          {editJenis === "TITIPAN" ? (
            <Field label="Nomor BAT">
              <Input value={editBat} onChange={(e) => setEditBat(e.target.value)} className="num" placeholder="029/BAT/1E/11/2026" />
            </Field>
          ) : null}
          <Field label="Keterangan">
            <Input value={editKet} onChange={(e) => setEditKet(e.target.value)} placeholder="Catatan pengiriman…" />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setEditingLog(null)}>Batal</Button>
            <Button type="submit" disabled={savingEdit}><Save className="size-4" /> {savingEdit ? "Menyimpan…" : "Simpan Perubahan"}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
