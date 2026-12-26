"use client";
import * as React from "react";
import Link from "next/link";
import {
  ArrowDownCircle, ArrowUpCircle, Boxes, CheckCheck, FileSpreadsheet, Fuel, History, Pencil, Plus, Save, Search, Trash2, Wrench,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Dialog, EmptyState, Field, HoverCombobox, HoverDropdown, Input, PageHeader, Segmented, Select, type ComboOption,
} from "@/components/ui/ui";
import { fmtDate, fmtDec, fmtNum, fmtRp } from "@/lib/format";
import type { InventoryItem, InventoryKategori, InventoryTransaction } from "@/lib/types";
import { cn } from "@/lib/cn";

const JALUR_PEMAKAIAN_OPTS = [
  "Jalur 1", "Jalur 2", "Jalur 3", "Jalur 4", "Jalur 5",
  "Jalur 6", "Jalur 7", "Jalur 8", "Jalur 9", "Jalur 10",
  "Produksi Plant 2F", "Proyek", "Workshop", "PPB Lain",
].map((j) => ({ value: j, label: j }));

const SATUAN_OPTS = ["Kg", "m3", "Bh", "Liter", "Pcs", "Set", "Zak", "Roll", "Unit", "Drum"];

const META: Record<
  InventoryKategori,
  { title: string; itemCol: string; subtitle: string; icon: typeof Boxes; defaultSatuan: string }
> = {
  MATERIAL: {
    title: "Pendatangan & Penerimaan — Material",
    itemCol: "Jenis Material",
    subtitle: "Monitoring stok harian MATGIS (Material Strategis): PC Wire, Kawat Spiral, PC Strand, PC Bar, Besi, Semen, Agregat & Aksesoris.",
    icon: Boxes,
    defaultSatuan: "Kg",
  },
  SUKU_CADANG: {
    title: "Pendatangan & Penerimaan — Suku Cadang",
    itemCol: "Jenis Suku Cadang",
    subtitle: "Kontrol persediaan dan pemakaian harian spare part mesin spinning, batching plant, jack stressing & cetakan.",
    icon: Wrench,
    defaultSatuan: "Pcs",
  },
  BBM: {
    title: "Pendatangan & Penerimaan — BBM",
    itemCol: "Jenis BBM / Pelumas",
    subtitle: "Pencatatan penerimaan dan konsumsi harian Solar Industri (HSD/B35), Pertalite, Oli Mesin & Grease operasional.",
    icon: Fuel,
    defaultSatuan: "Liter",
  },
};

function cleanNum(n: number): number {
  if (!Number.isFinite(n) || Math.abs(n) < 1e-6) return 0;
  return Math.round(n * 1000) / 1000;
}

function fmtQty(n: number): string {
  const c = cleanNum(n);
  if (Number.isInteger(c)) return fmtNum(c);
  return fmtDec(c);
}

interface ComputedRow {
  item: InventoryItem;
  stokLalu: number;
  pendatangan: number;
  pemakaian: number;
  saldoAkhir: number;
  umurHari: number | null;
  status: "HABIS" | "KRITIS" | "AMAN";
}

export function PenerimaanView({
  kategori,
  mode = "ALL",
}: {
  kategori: InventoryKategori;
  mode?: "ALL" | "PENDATANGAN" | "PEMAKAIAN";
}) {
  const { snap, dispatch, toast } = useData();
  const meta = META[kategori];
  const HeaderIcon = meta.icon;

  const [tanggal, setTanggal] = React.useState("2026-11-24");
  const [tab, setTab] = React.useState<"STOK" | "RIWAYAT">("STOK");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | "KRITIS" | "AMAN">("ALL");

  // Default tanggal hari ini pada client (SSR-safe untuk Next.js 16.5)
  React.useEffect(() => {
    if (mode === "PENDATANGAN" || mode === "PEMAKAIAN") {
      setTanggal(new Date().toISOString().slice(0, 10));
    }
  }, [mode]);

  // Quick Daily Entry Form state
  const [txItemId, setTxItemId] = React.useState("");
  const [txPendatangan, setTxPendatangan] = React.useState("");
  const [txPemakaian, setTxPemakaian] = React.useState("");
  const [txTotalRp, setTxTotalRp] = React.useState("");
  const [txHargaSatuan, setTxHargaSatuan] = React.useState("");
  const [manualHarga, setManualHarga] = React.useState(false);
  const [txJalur, setTxJalur] = React.useState("Jalur 1");
  const [txKet, setTxKet] = React.useState("");
  const [savingTx, setSavingTx] = React.useState(false);

  // Rumus otomatis Harga Satuan = Total Rupiah / Pendatangan (tetap editable)
  React.useEffect(() => {
    if (manualHarga) return;
    const qty = Number(txPendatangan) || 0;
    const rp = Number(txTotalRp) || 0;
    if (qty > 0 && rp > 0) {
      setTxHargaSatuan(String(Math.round((rp / qty) * 100) / 100));
    } else if (rp === 0) {
      setTxHargaSatuan("");
    }
  }, [txPendatangan, txTotalRp, manualHarga]);

  // Create / Edit Item Modal state
  const [openItemModal, setOpenItemModal] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<InventoryItem | null>(null);
  const [fKode, setFKode] = React.useState("");
  const [fNama, setFNama] = React.useState("");
  const [fSatuan, setFSatuan] = React.useState(meta.defaultSatuan);
  const [fStokAwal, setFStokAwal] = React.useState("0");
  const [fStokMin, setFStokMin] = React.useState(kategori === "MATERIAL" ? "50000" : "0");
  const [fHarga, setFHarga] = React.useState("");
  const [savingItem, setSavingItem] = React.useState(false);

  // Edit Historical Transaction Modal state
  const [editingTx, setEditingTx] = React.useState<InventoryTransaction | null>(null);
  const [eTxTgl, setETxTgl] = React.useState("");
  const [eTxIn, setETxIn] = React.useState("0");
  const [eTxOut, setETxOut] = React.useState("0");
  const [eTxJalur, setETxJalur] = React.useState("");
  const [eTxKet, setETxKet] = React.useState("");
  const [savingEditTx, setSavingEditTx] = React.useState(false);

  const items = React.useMemo(
    () => (snap?.inventory_items ?? []).filter((i) => i.kategori === kategori),
    [snap, kategori],
  );

  const itemMap = React.useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const categoryTxs = React.useMemo(() => {
    const ids = new Set(items.map((i) => i.id));
    return (snap?.inventory_transactions ?? [])
      .filter((tx) => ids.has(tx.item_id))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.created_at.localeCompare(a.created_at));
  }, [snap, items]);

  // Compute live inventory rows for selected date
  const computedRows: ComputedRow[] = React.useMemo(() => {
    const beforeNet = new Map<string, number>();
    const dayIn = new Map<string, number>();
    const dayOut = new Map<string, number>();

    for (const tx of categoryTxs) {
      if (tx.tanggal < tanggal) {
        beforeNet.set(tx.item_id, (beforeNet.get(tx.item_id) ?? 0) + (tx.pendatangan || 0) - (tx.pemakaian || 0));
      } else if (tx.tanggal === tanggal) {
        dayIn.set(tx.item_id, (dayIn.get(tx.item_id) ?? 0) + (tx.pendatangan || 0));
        dayOut.set(tx.item_id, (dayOut.get(tx.item_id) ?? 0) + (tx.pemakaian || 0));
      }
    }

    return items.map((item) => {
      const stokLalu = Math.max(0, cleanNum((item.stok_awal || 0) + (beforeNet.get(item.id) ?? 0)));
      const pendatangan = Math.max(0, cleanNum(dayIn.get(item.id) ?? 0));
      const pemakaian = Math.max(0, cleanNum(dayOut.get(item.id) ?? 0));
      const saldoAkhir = Math.max(0, cleanNum(stokLalu + pendatangan - pemakaian));
      const umurHari = pemakaian > 0 ? cleanNum(saldoAkhir / pemakaian) : null;
      const status: ComputedRow["status"] =
        saldoAkhir <= 0 ? "HABIS" : umurHari !== null && umurHari < 5 ? "KRITIS" : "AMAN";
      return { item, stokLalu, pendatangan, pemakaian, saldoAkhir, umurHari, status };
    });
  }, [items, categoryTxs, tanggal]);

  const filteredRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedRows.filter((r) => {
      if (statusFilter === "KRITIS" && r.status === "AMAN") return false;
      if (statusFilter === "AMAN" && r.status !== "AMAN") return false;
      if (!q) return true;
      return `${r.item.kode_sd} ${r.item.nama_item} ${r.item.satuan}`.toLowerCase().includes(q);
    });
  }, [computedRows, search, statusFilter]);

  const itemComboOptions: ComboOption[] = React.useMemo(
    () =>
      computedRows.map((r) => ({
        value: r.item.id,
        label: r.item.nama_item,
        sub: `KSD: ${r.item.kode_sd} • Saldo: ${fmtQty(r.saldoAkhir)} ${r.item.satuan}`,
        search: `${r.item.kode_sd} ${r.item.nama_item} ${r.item.satuan}`,
        right: (
          <Badge tone={r.status === "AMAN" ? "green" : "red"} className="num">
            {fmtQty(r.saldoAkhir)} {r.item.satuan}
          </Badge>
        ),
      })),
    [computedRows],
  );

  async function handleSaveTx(e: React.FormEvent) {
    e.preventDefault();
    const pend = mode === "PEMAKAIAN" ? 0 : Number(txPendatangan) || 0;
    const pem = mode === "PENDATANGAN" ? 0 : Number(txPemakaian) || 0;
    const totalRp = mode === "PENDATANGAN" && txTotalRp !== "" ? Math.max(0, Number(txTotalRp) || 0) : null;
    const hargaSat = mode === "PENDATANGAN" && txHargaSatuan !== "" ? Math.max(0, Number(txHargaSatuan) || 0) : null;

    if (!txItemId) {
      toast(`Pilih ${meta.itemCol} terlebih dahulu.`, "err");
      return;
    }
    if (mode === "PENDATANGAN" && pend <= 0) {
      toast("Isi jumlah Pendatangan (Masuk) > 0.", "err");
      return;
    }
    if (mode === "PEMAKAIAN" && pem <= 0) {
      toast("Isi jumlah Pemakaian Perhari > 0.", "err");
      return;
    }
    if (mode === "ALL" && pend <= 0 && pem <= 0) {
      toast("Isi nilai Pendatangan atau Pemakaian (> 0).", "err");
      return;
    }

    setSavingTx(true);
    const successMsg =
      kategori === "MATERIAL"
        ? mode === "PENDATANGAN"
          ? "Pendatangan tersimpan & tersinkron ke Material Strategis."
          : "Pemakaian tersimpan & tersinkron ke Material Strategis."
        : "Transaksi harian tersimpan & saldo stok diperbarui.";

    const ok = await dispatch(
      {
        op: "addInventoryTransaction",
        tx: {
          item_id: txItemId,
          tanggal,
          pendatangan: Math.max(0, pend),
          pemakaian: Math.max(0, pem),
          total_rupiah: totalRp,
          harga_satuan: hargaSat,
          jalur_pemakaian: mode === "PENDATANGAN" ? null : txJalur || null,
          keterangan: txKet.trim() || null,
        },
      },
      successMsg,
    );
    setSavingTx(false);
    if (ok) {
      setTxPendatangan("");
      setTxPemakaian("");
      setTxTotalRp("");
      setTxHargaSatuan("");
      setManualHarga(false);
      setTxKet("");
    }
  }

  function defaultStokMinFor(satuan: string): string {
    if (kategori !== "MATERIAL") return "0";
    return satuan.trim().toUpperCase() === "KG" ? "50000" : "50";
  }

  function openCreateItem() {
    setEditingItem(null);
    setFKode("");
    setFNama("");
    setFSatuan(meta.defaultSatuan);
    setFStokAwal("0");
    setFStokMin(defaultStokMinFor(meta.defaultSatuan));
    setFHarga("");
    setOpenItemModal(true);
  }

  function openEditItem(item: InventoryItem) {
    setEditingItem(item);
    setFKode(item.kode_sd);
    setFNama(item.nama_item);
    setFSatuan(item.satuan);
    setFStokAwal(String(item.stok_awal));
    setFStokMin(
      item.stok_minimal !== undefined && item.stok_minimal !== null
        ? String(item.stok_minimal)
        : defaultStokMinFor(item.satuan),
    );
    setFHarga(item.harga_satuan !== null ? String(item.harga_satuan) : "");
    setOpenItemModal(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!fNama.trim()) {
      toast("Nama item wajib diisi.", "err");
      return;
    }
    const stokMinVal = fStokMin !== "" ? Math.max(0, Number(fStokMin) || 0) : null;
    setSavingItem(true);
    let ok = false;
    if (editingItem) {
      ok = await dispatch(
        {
          op: "updateInventoryItem",
          id: editingItem.id,
          patch: {
            kode_sd: fKode.trim() || "-",
            nama_item: fNama.trim(),
            satuan: fSatuan.trim() || meta.defaultSatuan,
            stok_awal: Math.max(0, Number(fStokAwal) || 0),
            stok_minimal: stokMinVal,
            harga_satuan: fHarga !== "" ? Number(fHarga) : null,
          },
        },
        `Item ${fNama.trim()} berhasil diperbarui.`,
      );
    } else {
      ok = await dispatch(
        {
          op: "createInventoryItem",
          item: {
            kategori,
            kode_sd: fKode.trim() || "-",
            nama_item: fNama.trim(),
            satuan: fSatuan.trim() || meta.defaultSatuan,
            stok_awal: Math.max(0, Number(fStokAwal) || 0),
            stok_minimal: stokMinVal,
            harga_satuan: fHarga !== "" ? Number(fHarga) : null,
          },
        },
        `Item baru ${fNama.trim()} ditambahkan.`,
      );
    }
    setSavingItem(false);
    if (ok) setOpenItemModal(false);
  }

  function openEditTransaction(tx: InventoryTransaction) {
    setEditingTx(tx);
    setETxTgl(tx.tanggal);
    setETxIn(String(tx.pendatangan));
    setETxOut(String(tx.pemakaian));
    setETxJalur(tx.jalur_pemakaian ?? "");
    setETxKet(tx.keterangan ?? "");
  }

  async function handleSaveEditTx(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTx) return;
    setSavingEditTx(true);
    const ok = await dispatch(
      {
        op: "updateInventoryTransaction",
        id: editingTx.id,
        patch: {
          tanggal: eTxTgl,
          pendatangan: Math.max(0, Number(eTxIn) || 0),
          pemakaian: Math.max(0, Number(eTxOut) || 0),
          jalur_pemakaian: eTxJalur.trim() || null,
          keterangan: eTxKet.trim() || null,
        },
      },
      "Riwayat transaksi diperbarui & saldo stok terkalkulasi ulang.",
    );
    setSavingEditTx(false);
    if (ok) setEditingTx(null);
  }

  const exportUrl = `/api/export/excel?type=inventory&kategori=${kategori}&tanggal=${encodeURIComponent(tanggal)}`;
  const selectedItem = txItemId ? itemMap.get(txItemId) : undefined;
  const pageTitle =
    kategori === "MATERIAL" && mode === "PENDATANGAN"
      ? "Pendatangan Material (MATGIS)"
      : kategori === "MATERIAL" && mode === "PEMAKAIAN"
        ? "Pemakaian Material / Hari (MATGIS)"
        : meta.title;

  return (
    <div className="space-y-4">
      <PageHeader
        title={pageTitle}
        subtitle={meta.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {kategori === "MATERIAL" ? (
              <div className="inline-flex rounded-md border border-line bg-slate-100 p-0.5">
                <Link
                  href="/penerimaan/material/pendatangan"
                  prefetch={true}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors",
                    mode === "PENDATANGAN" ? "bg-surface text-navy shadow-xs" : "text-muted hover:text-ink",
                  )}
                >
                  <ArrowDownCircle className="size-3.5 text-ok" /> Pendatangan
                </Link>
                <Link
                  href="/penerimaan/material/pemakaian"
                  prefetch={true}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors",
                    mode === "PEMAKAIAN" ? "bg-surface text-navy shadow-xs" : "text-muted hover:text-ink",
                  )}
                >
                  <ArrowUpCircle className="size-3.5 text-wika" /> Pemakaian / Hari
                </Link>
              </div>
            ) : null}
            <Button variant="primary" onClick={openCreateItem}>
              <Plus className="size-4" /> Tambah Jenis Item Baru
            </Button>
            <Button asChild variant="navy">
              <a href={exportUrl} download>
                <FileSpreadsheet className="size-4" /> Export Excel (.xlsx)
              </a>
            </Button>
          </div>
        }
      />

      {/* Form Input Operasional (Tanpa KPI Monitoring di Atas) */}
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle className="flex items-center gap-2">
            {mode === "PENDATANGAN" ? (
              <><ArrowDownCircle className="size-4 text-ok" /> Form Input Pendatangan Material</>
            ) : mode === "PEMAKAIAN" ? (
              <><ArrowUpCircle className="size-4 text-wika" /> Form Input Pemakaian Material / Hari</>
            ) : (
              <><HeaderIcon className="size-4 text-wika" /> Input Cepat Pendatangan &amp; Pemakaian Harian ({fmtDate(tanggal)})</>
            )}
          </CardTitle>
          {kategori === "MATERIAL" ? (
            <Badge tone="green">Auto-Sync ke Spreadsheet Opname &amp; Material Strategis</Badge>
          ) : (
            <span className="text-xs text-muted">Isi Pendatangan (masuk) dan/atau Pemakaian Per Hari (keluar) lalu Simpan.</span>
          )}
        </CardHeader>
        <CardBody>
          {mode === "PENDATANGAN" ? (
            <form onSubmit={handleSaveTx} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <Field label="Tanggal" className="md:col-span-2">
                <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
              </Field>
              <Field label="Jenis Material" className="md:col-span-4">
                <HoverCombobox
                  options={itemComboOptions}
                  value={txItemId}
                  onChange={setTxItemId}
                  placeholder="Pilih Jenis Material (Kg / m3 / Bh)…"
                />
              </Field>
              <Field label={`Pendatangan (Masuk)${selectedItem ? ` (${selectedItem.satuan})` : ""}`} className="md:col-span-2">
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txPendatangan}
                  onChange={(e) => { setManualHarga(false); setTxPendatangan(e.target.value); }}
                  placeholder="0"
                  className="num text-right"
                  required
                />
              </Field>
              <Field
                label="Total Rupiah"
                hint={txTotalRp && Number(txTotalRp) > 0 ? fmtRp(Number(txTotalRp)) : undefined}
                className="md:col-span-2"
              >
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txTotalRp}
                  onChange={(e) => { setManualHarga(false); setTxTotalRp(e.target.value); }}
                  placeholder="0"
                  className="num text-right"
                />
              </Field>
              <Field label="Harga Satuan (Auto)" className="md:col-span-2">
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txHargaSatuan}
                  onChange={(e) => { setManualHarga(true); setTxHargaSatuan(e.target.value); }}
                  placeholder="Total Rp / Masuk"
                  className="num text-right"
                />
              </Field>
              <Field label="Keterangan" className="md:col-span-9">
                <Input value={txKet} onChange={(e) => setTxKet(e.target.value)} placeholder="Catatan supplier, no. surat jalan, atau PO…" />
              </Field>
              <div className="md:col-span-3">
                <Button type="submit" variant="success" className="w-full" disabled={savingTx}>
                  <CheckCheck className="size-4" /> {savingTx ? "Menyimpan…" : "Simpan Pendatangan"}
                </Button>
              </div>
            </form>
          ) : mode === "PEMAKAIAN" ? (
            <form onSubmit={handleSaveTx} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <Field label="Tanggal" className="md:col-span-2">
                <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
              </Field>
              <Field label="Jenis Material" className="md:col-span-4">
                <HoverCombobox
                  options={itemComboOptions}
                  value={txItemId}
                  onChange={setTxItemId}
                  placeholder="Pilih Jenis Material…"
                />
              </Field>
              <Field label={`Pemakaian Perhari${selectedItem ? ` (${selectedItem.satuan})` : ""}`} className="md:col-span-2">
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txPemakaian}
                  onChange={(e) => setTxPemakaian(e.target.value)}
                  placeholder="0"
                  className="num text-right"
                  required
                />
              </Field>
              <Field label="Jalur Pemakaian" className="md:col-span-2">
                <HoverDropdown options={JALUR_PEMAKAIAN_OPTS} value={txJalur} onChange={setTxJalur} placeholder="Pilih jalur…" />
              </Field>
              <div className="md:col-span-2">
                <Button type="submit" className="w-full" disabled={savingTx}>
                  <CheckCheck className="size-4" /> {savingTx ? "Menyimpan…" : "Simpan Pemakaian"}
                </Button>
              </div>
              <Field label="Keterangan" className="md:col-span-12">
                <Input value={txKet} onChange={(e) => setTxKet(e.target.value)} placeholder="Catatan peruntukan jalur, shift, atau proyek…" />
              </Field>
            </form>
          ) : (
            <form onSubmit={handleSaveTx} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <Field label="Tanggal" className="md:col-span-2">
                <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} required />
              </Field>
              <Field label={meta.itemCol} className="md:col-span-3">
                <HoverCombobox
                  options={itemComboOptions}
                  value={txItemId}
                  onChange={setTxItemId}
                  placeholder={`Pilih ${meta.itemCol}…`}
                />
              </Field>
              <Field label="Pendatangan (Masuk)" className="md:col-span-2">
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txPendatangan}
                  onChange={(e) => setTxPendatangan(e.target.value)}
                  placeholder="0"
                  className="num text-right"
                />
              </Field>
              <Field label="Pemakaian / Hari (Keluar)" className="md:col-span-2">
                <Input
                  type="number"
                  step="any"
                  min={0}
                  value={txPemakaian}
                  onChange={(e) => setTxPemakaian(e.target.value)}
                  placeholder="0"
                  className="num text-right"
                />
              </Field>
              <Field label="Jalur Pemakaian" className="md:col-span-2">
                <HoverDropdown options={JALUR_PEMAKAIAN_OPTS} value={txJalur} onChange={setTxJalur} placeholder="Pilih jalur…" />
              </Field>
              <div className="md:col-span-1">
                <Button type="submit" className="w-full" disabled={savingTx}>
                  <CheckCheck className="size-4" />
                </Button>
              </div>
              <Field label="Keterangan (opsional)" className="md:col-span-12">
                <Input value={txKet} onChange={(e) => setTxKet(e.target.value)} placeholder="Catatan surat jalan, supplier, atau peruntukan jalur…" />
              </Field>
            </form>
          )}
        </CardBody>
      </Card>

      {/* Main Inventory Table & Transaction History Switcher */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <Segmented<"STOK" | "RIWAYAT">
            value={tab}
            onChange={setTab}
            options={[
              { value: "STOK", label: "Posisi Stok & Umur Pemakaian", count: computedRows.length },
              { value: "RIWAYAT", label: "Riwayat Transaksi Harian", count: categoryTxs.length },
            ]}
          />
          {tab === "STOK" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari KSD / Nama item…"
                  className="min-h-9 h-9 pl-8 text-xs"
                />
              </div>
              <Select
                aria-label="Filter status stok"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | "KRITIS" | "AMAN")}
                className="min-h-9 h-9 text-xs font-semibold"
              >
                <option value="ALL">Status: Semua</option>
                <option value="KRITIS">Kritis / Habis</option>
                <option value="AMAN">Aman</option>
              </Select>
            </div>
          ) : null}
        </div>

        {tab === "STOK" ? (
          <div className="overflow-x-auto">
            {filteredRows.length === 0 ? (
              <EmptyState icon={<HeaderIcon className="size-8" />} title="Tidak ada item yang cocok" hint="Ubah kata kunci pencarian atau tambah jenis item baru." />
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-navy text-white">
                    <th className="border-r border-white/15 px-3 py-2.5 text-left text-[11px] font-bold uppercase">KSD / Kode</th>
                    <th className="min-w-[210px] border-r border-white/15 px-3 py-2.5 text-left text-[11px] font-bold uppercase">{meta.itemCol}</th>
                    <th className="border-r border-white/15 px-2.5 py-2.5 text-center text-[11px] font-bold uppercase">Satuan</th>
                    <th className="border-r border-white/15 px-3 py-2.5 text-right text-[11px] font-bold uppercase">Volume / Stok Lalu</th>
                    <th className="border-r border-white/15 px-3 py-2.5 text-right text-[11px] font-bold uppercase">Pendatangan</th>
                    <th className="border-r border-white/15 px-3 py-2.5 text-right text-[11px] font-bold uppercase">Pemakaian (Per Hari)</th>
                    <th className="border-r border-white/15 bg-wika px-3 py-2.5 text-right text-[11px] font-bold uppercase">Volume / Stok Saat Ini (Saldo Akhir)</th>
                    {kategori === "MATERIAL" ? (
                      <th className="border-r border-white/15 px-3 py-2.5 text-right text-[11px] font-bold uppercase">Stok Minimal</th>
                    ) : null}
                    <th className="border-r border-white/15 px-3 py-2.5 text-right text-[11px] font-bold uppercase">Umur Stok (Hari)</th>
                    <th className="border-r border-white/15 px-2.5 py-2.5 text-center text-[11px] font-bold uppercase">Status</th>
                    <th className="w-20 px-2.5 py-2.5 text-center text-[11px] font-bold uppercase">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => {
                    const minVal = kategori === "MATERIAL"
                      ? (r.item.stok_minimal !== undefined && r.item.stok_minimal !== null
                          ? r.item.stok_minimal
                          : r.item.satuan.trim().toUpperCase() === "KG" ? 50000 : 50)
                      : 0;
                    const belowMin = kategori === "MATERIAL" && minVal > 0 && r.saldoAkhir < minVal;
                    const isCritical = r.status === "KRITIS" || r.status === "HABIS" || belowMin;
                    return (
                      <tr
                        key={r.item.id}
                        className={cn(
                          "border-b border-line transition-colors hover:bg-hover",
                          isCritical && "bg-alert-soft/35",
                        )}
                      >
                        <td className="num border-r border-line/70 px-3 py-2 font-semibold text-navy">{r.item.kode_sd}</td>
                        <td className="border-r border-line/70 px-3 py-2 font-semibold text-ink">{r.item.nama_item}</td>
                        <td className="border-r border-line/70 px-2.5 py-2 text-center text-muted">{r.item.satuan}</td>
                        <td className="num border-r border-line/70 px-3 py-2 text-right text-ink">{fmtQty(r.stokLalu)}</td>
                        <td className={cn("num border-r border-line/70 px-3 py-2 text-right", r.pendatangan > 0 ? "font-bold text-ok" : "text-slate-300")}>
                          {r.pendatangan > 0 ? `+${fmtQty(r.pendatangan)}` : "–"}
                        </td>
                        <td className={cn("num border-r border-line/70 px-3 py-2 text-right", r.pemakaian > 0 ? "font-semibold text-wika-dark" : "text-slate-300")}>
                          {r.pemakaian > 0 ? fmtQty(r.pemakaian) : "–"}
                        </td>
                        <td className={cn("num border-r border-line/70 bg-wika-soft/30 px-3 py-2 text-right font-extrabold", isCritical ? "text-alert" : "text-navy")}>
                          {fmtQty(r.saldoAkhir)}
                        </td>
                        {kategori === "MATERIAL" ? (
                          <td className="num border-r border-line/70 px-3 py-2 text-right text-muted">
                            {fmtQty(minVal)}
                            {r.item.satuan.trim().toUpperCase() === "KG" ? (
                              <span className="ml-1 text-[10px] text-slate-400">({fmtQty(minVal / 1000)} T)</span>
                            ) : null}
                          </td>
                        ) : null}
                        <td className={cn("num border-r border-line/70 px-3 py-2 text-right font-bold", r.umurHari !== null && r.umurHari < 5 ? "text-alert" : "text-ink")}>
                          {r.umurHari !== null ? `${fmtDec(r.umurHari)} hr` : "–"}
                        </td>
                        <td className="border-r border-line/70 px-2.5 py-2 text-center">
                          {r.status === "HABIS" ? (
                            <Badge tone="red">HABIS</Badge>
                          ) : belowMin ? (
                            <Badge tone="red">DI BAWAH MIN</Badge>
                          ) : r.status === "KRITIS" ? (
                            <Badge tone="red">KRITIS</Badge>
                          ) : (
                            <Badge tone="green">AMAN</Badge>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditItem(r.item)}
                              className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
                              title="Edit item"
                              aria-label="Edit item"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Hapus item ${r.item.nama_item} beserta seluruh riwayat transaksinya?`)) {
                                  dispatch({ op: "deleteInventoryItem", id: r.item.id }, `Item ${r.item.nama_item} dihapus.`);
                                }
                              }}
                              className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
                              title="Hapus item"
                              aria-label="Hapus item"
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
        ) : (
          <div className="overflow-x-auto">
            {categoryTxs.length === 0 ? (
              <EmptyState icon={<History className="size-8" />} title="Belum ada transaksi harian" hint="Catat pendatangan atau pemakaian pada formulir cepat di atas." />
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line bg-slate-50 text-[11px] uppercase text-muted">
                    <th className="px-3 py-2 text-left font-bold">Tanggal</th>
                    <th className="px-3 py-2 text-left font-bold">KSD / Item</th>
                    <th className="px-3 py-2 text-right font-bold">Pendatangan</th>
                    <th className="px-3 py-2 text-right font-bold">Pemakaian</th>
                    <th className="px-3 py-2 text-left font-bold">Jalur Pemakaian</th>
                    <th className="px-3 py-2 text-left font-bold">Keterangan</th>
                    <th className="w-20 px-2 py-2 text-center font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryTxs.map((tx) => {
                    const it = itemMap.get(tx.item_id);
                    return (
                      <tr key={tx.id} className="border-b border-line/60 hover:bg-hover">
                        <td className="num whitespace-nowrap px-3 py-2 font-semibold text-navy">{fmtDate(tx.tanggal)}</td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-ink">{it?.nama_item ?? "–"}</div>
                          <div className="num text-[10px] text-muted">{it?.kode_sd ?? "-"} ({it?.satuan ?? ""})</div>
                        </td>
                        <td className="num px-3 py-2 text-right font-bold text-ok">{tx.pendatangan > 0 ? `+${fmtQty(tx.pendatangan)}` : "–"}</td>
                        <td className="num px-3 py-2 text-right font-bold text-wika-dark">{tx.pemakaian > 0 ? `-${fmtQty(tx.pemakaian)}` : "–"}</td>
                        <td className="px-3 py-2 text-muted">{tx.jalur_pemakaian ?? "–"}</td>
                        <td className="px-3 py-2 text-muted">{tx.keterangan ?? "–"}</td>
                        <td className="px-2 py-2">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTransaction(tx)}
                              className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
                              title="Edit transaksi"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Hapus transaksi ${it?.nama_item ?? ""} tanggal ${fmtDate(tx.tanggal)}?`)) {
                                  dispatch({ op: "deleteInventoryTransaction", id: tx.id }, "Transaksi dihapus & saldo diperbarui.");
                                }
                              }}
                              className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
                              title="Hapus transaksi"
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
        )}
      </Card>

      {/* Modal: Tambah / Edit Jenis Item */}
      <Dialog
        open={openItemModal}
        onOpenChange={setOpenItemModal}
        title={editingItem ? `Edit ${meta.itemCol}` : `Tambah ${meta.itemCol} Baru`}
        description="Perubahan langsung tersimpan ke database & memperbarui saldo stok."
      >
        <form onSubmit={handleSaveItem} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="KSD / Kode Sumber Daya">
              <Input value={fKode} onChange={(e) => setFKode(e.target.value)} placeholder="121003" className="num" />
            </Field>
            <Field label="Satuan *">
              <Select
                value={fSatuan}
                onChange={(e) => {
                  const next = e.target.value;
                  setFSatuan(next);
                  if (!editingItem && kategori === "MATERIAL") {
                    setFStokMin(defaultStokMinFor(next));
                  }
                }}
              >
                {(SATUAN_OPTS.includes(fSatuan) ? SATUAN_OPTS : [fSatuan, ...SATUAN_OPTS]).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={`${meta.itemCol} *`}>
            <Input value={fNama} onChange={(e) => setFNama(e.target.value)} placeholder="Mis. Pc Wire 7 mm / Solar Industri HSD" required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Volume / Stok Awal">
              <Input type="number" step="any" min={0} value={fStokAwal} onChange={(e) => setFStokAwal(e.target.value)} className="num text-right" required />
            </Field>
            <Field
              label={`Stok Minimal (${fSatuan})`}
              hint={kategori === "MATERIAL" && fSatuan.toUpperCase() === "KG" ? "Default 50.000 Kg (50 Ton)" : undefined}
            >
              <Input type="number" step="any" min={0} value={fStokMin} onChange={(e) => setFStokMin(e.target.value)} className="num text-right" placeholder="50000" />
            </Field>
            <Field label="Harga Satuan (Rp)">
              <Input type="number" step="any" min={0} value={fHarga} onChange={(e) => setFHarga(e.target.value)} className="num text-right" placeholder="0" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setOpenItemModal(false)}>Batal</Button>
            <Button type="submit" disabled={savingItem}><Save className="size-4" /> {savingItem ? "Menyimpan…" : "Simpan"}</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal: Edit Historical Transaction */}
      <Dialog
        open={Boolean(editingTx)}
        onOpenChange={(o) => !o && setEditingTx(null)}
        title="Edit Transaksi Harian"
        description="Koreksi data pendatangan/pemakaian secara langsung."
      >
        <form onSubmit={handleSaveEditTx} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tanggal">
              <Input type="date" value={eTxTgl} onChange={(e) => setETxTgl(e.target.value)} required />
            </Field>
            <Field label="Pendatangan">
              <Input type="number" step="any" min={0} value={eTxIn} onChange={(e) => setETxIn(e.target.value)} className="num text-right" />
            </Field>
            <Field label="Pemakaian">
              <Input type="number" step="any" min={0} value={eTxOut} onChange={(e) => setETxOut(e.target.value)} className="num text-right" />
            </Field>
          </div>
          <Field label="Jalur Pemakaian">
            <Input value={eTxJalur} onChange={(e) => setETxJalur(e.target.value)} placeholder="Jalur 1 / Workshop / Proyek" />
          </Field>
          <Field label="Keterangan">
            <Input value={eTxKet} onChange={(e) => setETxKet(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setEditingTx(null)}>Batal</Button>
            <Button type="submit" disabled={savingEditTx}><Save className="size-4" /> {savingEditTx ? "Menyimpan…" : "Simpan Perubahan"}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
