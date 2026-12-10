"use client";
import * as React from "react";
import { AlertTriangle, CalendarPlus, CheckCheck, Pencil, Plus, Save, Trash2, Truck } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton } from "@/components/controls";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Combobox, Dialog, EmptyState, Field, Input, NumInput, PageHeader, Segmented, Select, type ComboOption,
} from "@/components/ui/ui";
import { dayName, fmtDate, fmtNum } from "@/lib/format";
import { distributionMatrix, MAX_RIT } from "@/lib/reports";
import { weekDays, weekOf } from "@/lib/wika";
import type { DistributionLog, JenisStok } from "@/lib/types";
import { cn } from "@/lib/cn";

const CUSTOM_DAYS_KEY = "pcp-dist-custom-days-v1";

interface RitItem {
  key: string;
  nomor_rit: number;
  qty: string;
  nopol: string;
}

interface CustomDayEntry {
  tanggal: string;
  note?: string;
}

export default function DistribusiPage() {
  const { snap, computed, dispatch, weekStart, setMinggu, toast } = useData();
  const baseDays = React.useMemo(() => weekDays(weekStart), [weekStart]);

  const [customDays, setCustomDays] = React.useState<CustomDayEntry[]>([]);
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

  // Add New Day modal state (supports 2026 & 2027)
  const [openAddDay, setOpenAddDay] = React.useState(false);
  const [newDayDate, setNewDayDate] = React.useState("2026-11-26");
  const [newDayNote, setNewDayNote] = React.useState("");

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

  // Restore saved custom days
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_DAYS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomDayEntry[];
        if (Array.isArray(parsed)) setCustomDays(parsed);
      }
    } catch { /* ignore */ }
  }, []);

  // Merge base week days + any days from distribution logs + user-added custom days
  const visibleDays = React.useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const d of baseDays) map.set(d, undefined);
    for (const c of customDays) map.set(c.tanggal, c.note);
    return Array.from(map.entries())
      .map(([d, note]) => ({ tanggal: d, note, isCustom: !baseDays.includes(d) }))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [baseDays, customDays]);

  React.useEffect(() => {
    if (!visibleDays.some((x) => x.tanggal === tanggal) && visibleDays.length > 0) {
      setTanggal(baseDays[0]);
    }
  }, [visibleDays, tanggal, baseDays]);

  function handleAddNewDay(e: React.FormEvent) {
    e.preventDefault();
    if (!newDayDate) return;
    const w = weekOf(newDayDate);
    setCustomDays((prev) => {
      const filtered = prev.filter((x) => x.tanggal !== newDayDate);
      const next = [...filtered, { tanggal: newDayDate, note: newDayNote.trim() || undefined }];
      try { localStorage.setItem(CUSTOM_DAYS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    setMinggu(w.minggu);
    setTanggal(newDayDate);
    setOpenAddDay(false);
    setNewDayNote("");
    toast(`Hari baru ${dayName(newDayDate)}, ${fmtDate(newDayDate)} (Minggu ${w.minggu}/${w.tahun}) ditambahkan.`, "ok");
  }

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

  const dayLogs = React.useMemo(
    () => (snap?.distribution_logs ?? []).filter((l) => l.tanggal === tanggal).sort((a, b) => a.nomor_rit - b.nomor_rit),
    [snap, tanggal],
  );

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

  const newDayWeekInfo = newDayDate ? weekOf(newDayDate) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Distribusi & Ritase Harian"
        subtitle="Input ritase harian (AKTIF & TITIPAN) yang langsung memotong Stock Aktif / Titipan dan tersinkron ke Google Sheets."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => setOpenAddDay(true)}>
              <CalendarPlus className="size-4" /> + Tambah Hari Baru
            </Button>
            <ExportButton type="distribusi" label="Export Rekap Distribusi (.xlsx)" />
          </div>
        }
      />

      {/* Date Pills (Thursday - Wednesday + Custom Added Days) + Daily Summary Banner */}
      <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {visibleDays.map((d) => {
            const active = d.tanggal === tanggal;
            return (
              <button
                key={d.tanggal}
                type="button"
                onClick={() => {
                  setTanggal(d.tanggal);
                  const w = weekOf(d.tanggal);
                  setMinggu(w.minggu);
                }}
                title={d.note || `${dayName(d.tanggal)}, ${fmtDate(d.tanggal)}`}
                className={cn(
                  "focus-ring touch-target relative flex shrink-0 flex-col items-center rounded-md border px-3 py-1.5 text-xs transition-colors",
                  active
                    ? "border-wika bg-wika text-white"
                    : d.isCustom
                      ? "border-wika/40 bg-wika-soft/50 text-navy hover:bg-wika-soft"
                      : "border-line bg-surface text-ink hover:bg-hover",
                )}
              >
                <span className="font-bold">{dayName(d.tanggal).slice(0, 3)}</span>
                <span className="num text-[11px] opacity-90">{d.tanggal.slice(8)}/{d.tanggal.slice(5, 7)}</span>
                {d.tanggal.slice(0, 4) !== "2026" ? (
                  <span className="num text-[9px] opacity-80">{d.tanggal.slice(0, 4)}</span>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setOpenAddDay(true)}
            className="focus-ring touch-target flex shrink-0 items-center gap-1 rounded-md border border-dashed border-wika/60 bg-wika-soft/40 px-3 py-2 text-xs font-bold text-wika-dark hover:bg-wika-soft"
          >
            <Plus className="size-3.5" /> Hari Baru
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-navy px-4 py-2 text-white">
          <div className="flex items-center gap-2">
            <Truck className="size-4 text-sky-300" />
            <span className="text-xs text-slate-300">Total Rit Hari Ini:</span>
            <span className="num text-base font-extrabold">{fmtNum(matrix.totalRit)} Rit</span>
          </div>
          <span className="h-4 w-px bg-white/20" />
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-300">Total Terkirim:</span>
            <span className="num text-base font-extrabold text-emerald-300">{fmtNum(matrix.totalBatang)} btg</span>
          </div>
        </div>
      </div>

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

      {/* Modal: + Tambah Hari Baru (2026 & 2027) */}
      <Dialog
        open={openAddDay}
        onOpenChange={setOpenAddDay}
        title="Tambah Hari Baru — Distribusi & Ritase"
        description="Pilih tanggal (mendukung tahun 2026 & 2027) untuk membuka tab hari baru dan mencatat ritase truk."
      >
        <form onSubmit={handleAddNewDay} className="space-y-4">
          <Field
            label="Pilih Tanggal Pengiriman *"
            hint={
              newDayWeekInfo ? (
                <span className="num font-semibold text-wika-dark">
                  {dayName(newDayDate)}, {fmtDate(newDayDate)} • Otomatis masuk Minggu {newDayWeekInfo.minggu}/{newDayWeekInfo.tahun} (Siklus Kamis–Rabu)
                </span>
              ) : undefined
            }
          >
            <Input
              type="date"
              min="2026-01-01"
              max="2027-12-31"
              value={newDayDate}
              onChange={(e) => setNewDayDate(e.target.value)}
              required
            />
          </Field>
          <Field label="Catatan Hari (opsional)">
            <Input
              value={newDayNote}
              onChange={(e) => setNewDayNote(e.target.value)}
              placeholder="Mis. Pengiriman proyek tol / lembur hari libur"
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setOpenAddDay(false)}>Batal</Button>
            <Button type="submit"><CalendarPlus className="size-4" /> Buka Hari Baru</Button>
          </div>
        </form>
      </Dialog>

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
