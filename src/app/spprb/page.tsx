"use client";
import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CheckCheck, FilePlus2, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { DataTable } from "@/components/data-table";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Dialog, Field, Input, NumInput, PageHeader, Select,
} from "@/components/ui/ui";
import { fmtDate, fmtNum, fmtRp } from "@/lib/format";
import { KATEGORI_LABEL, KLASIFIKASI, parseKodeFromSpprb, WILAYAH_OPTIONS } from "@/lib/wika";
import type { KategoriSheet, KodeKlasifikasi, Order } from "@/lib/types";

interface SpprbItemDraft {
  key: string;
  id?: string;
  kode_sumber_daya: string;
  type_produk: string;
  qty_spprb: string;
  harga_satuan: string;
  prod_sd_minggu_lalu?: number;
  dist_sd_minggu_lalu?: number;
}

let itemSeq = 1;
const emptyItem = (key?: string): SpprbItemDraft => ({
  key: key ?? `spprb-item-${++itemSeq}`,
  kode_sumber_daya: "",
  type_produk: "",
  qty_spprb: "",
  harga_satuan: "",
});

export default function InputSpprbPage() {
  const { snap, dispatch, toast } = useData();

  // Create Form State
  const [noSpprb, setNoSpprb] = React.useState("");
  const [noNpp, setNoNpp] = React.useState("");
  const [pelanggan, setPelanggan] = React.useState("");
  const [proyek, setProyek] = React.useState("");
  const [wilayah, setWilayah] = React.useState(WILAYAH_OPTIONS[0]);
  const [tanggalTerima, setTanggalTerima] = React.useState("2026-11-24");
  const [kodeKlas, setKodeKlas] = React.useState<KodeKlasifikasi>("RT");
  const [kategori, setKategori] = React.useState<KategoriSheet>("PRACETAK");
  const [items, setItems] = React.useState<SpprbItemDraft[]>(() => [emptyItem("spprb-item-0")]);
  const [saving, setSaving] = React.useState(false);

  // Edit Modal State
  const [editingOrder, setEditingOrder] = React.useState<Order | null>(null);
  const [editNoSpprb, setEditNoSpprb] = React.useState("");
  const [editNoNpp, setEditNoNpp] = React.useState("");
  const [editPelanggan, setEditPelanggan] = React.useState("");
  const [editProyek, setEditProyek] = React.useState("");
  const [editWilayah, setEditWilayah] = React.useState(WILAYAH_OPTIONS[0]);
  const [editTanggalTerima, setEditTanggalTerima] = React.useState("");
  const [editKodeKlas, setEditKodeKlas] = React.useState<KodeKlasifikasi>("RT");
  const [editKategori, setEditKategori] = React.useState<KategoriSheet>("PRACETAK");
  const [editItems, setEditItems] = React.useState<SpprbItemDraft[]>([]);
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Auto-classifier from No. SPPrB (Create Form)
  const detectedKode = React.useMemo(() => parseKodeFromSpprb(noSpprb), [noSpprb]);
  React.useEffect(() => {
    if (!detectedKode) return;
    setKodeKlas(detectedKode);
    const info = KLASIFIKASI[detectedKode];
    if (info.sheetDefault) {
      setKategori(info.sheetDefault);
    } else if (detectedKode === "PI" && kategori !== "TP_BULAT" && kategori !== "TP_KOTAK") {
      setKategori("TP_BULAT");
    }
  }, [detectedKode, kategori]);

  // Auto-classifier from No. SPPrB (Edit Modal)
  const editDetectedKode = React.useMemo(() => parseKodeFromSpprb(editNoSpprb), [editNoSpprb]);
  React.useEffect(() => {
    if (!editingOrder || !editDetectedKode) return;
    setEditKodeKlas(editDetectedKode);
    const info = KLASIFIKASI[editDetectedKode];
    if (info.sheetDefault) {
      setEditKategori(info.sheetDefault);
    } else if (editDetectedKode === "PI" && editKategori !== "TP_BULAT" && editKategori !== "TP_KOTAK") {
      setEditKategori("TP_BULAT");
    }
  }, [editingOrder, editDetectedKode, editKategori]);

  const itemsSummary = React.useMemo(() => {
    const count = new Map<string, number>();
    const qty = new Map<string, number>();
    const nilai = new Map<string, number>();
    (snap?.order_items ?? []).forEach((it) => {
      count.set(it.order_id, (count.get(it.order_id) ?? 0) + 1);
      qty.set(it.order_id, (qty.get(it.order_id) ?? 0) + (it.qty_spprb || 0));
      nilai.set(it.order_id, (nilai.get(it.order_id) ?? 0) + (it.qty_spprb || 0) * (it.harga_satuan || 0));
    });
    return { count, qty, nilai };
  }, [snap?.order_items]);

  const createTotalNilai = React.useMemo(
    () => items.reduce((s, i) => s + (Number(i.qty_spprb) || 0) * (Number(i.harga_satuan) || 0), 0),
    [items],
  );
  const editTotalNilai = React.useMemo(
    () => editItems.reduce((s, i) => s + (Number(i.qty_spprb) || 0) * (Number(i.harga_satuan) || 0), 0),
    [editItems],
  );

  function resetCreateForm() {
    setNoSpprb("");
    setNoNpp("");
    setPelanggan("");
    setProyek("");
    setWilayah(WILAYAH_OPTIONS[0]);
    setTanggalTerima("2026-11-24");
    setKodeKlas("RT");
    setKategori("PRACETAK");
    setItems([emptyItem()]);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validItems = items.filter((i) => i.type_produk.trim() && (Number(i.qty_spprb) || 0) > 0);
    if (!noSpprb.trim() || !noNpp.trim() || !pelanggan.trim() || !validItems.length) {
      toast("Lengkapi No. SPPrB, No. NPP, Pelanggan, dan minimal 1 Type Produk dengan Qty > 0.", "err");
      return;
    }
    const totalQtyValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0), 0);
    const totalNilaiValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0) * Math.max(0, Number(i.harga_satuan) || 0), 0);
    const avgHarga = totalQtyValid > 0 && totalNilaiValid > 0 ? Math.round(totalNilaiValid / totalQtyValid) : 0;

    setSaving(true);
    const ok = await dispatch(
      {
        op: "createOrder",
        order: {
          no_npp: noNpp.trim(),
          no_spprb: noSpprb.trim(),
          pelanggan: pelanggan.trim(),
          proyek: proyek.trim() || pelanggan.trim(),
          wilayah_penjualan: wilayah,
          kode_klasifikasi: kodeKlas,
          kategori_sheet: kategori,
          tanggal_penerimaan_spprb: tanggalTerima || null,
          jalur_default: null,
          harga_satuan: avgHarga > 0 ? avgHarga : null,
        },
        items: validItems.map((i) => ({
          kode_sumber_daya: i.kode_sumber_daya.trim() || "-",
          type_produk: i.type_produk.trim(),
          qty_spprb: Math.round(Number(i.qty_spprb) || 0),
          prod_sd_minggu_lalu: 0,
          dist_sd_minggu_lalu: 0,
          volume_m3_per_unit: null,
          harga_satuan: i.harga_satuan !== "" && Number(i.harga_satuan) > 0 ? Math.max(0, Number(i.harga_satuan)) : null,
        })),
      },
      `SPPrB ${noSpprb.trim()} (${KATEGORI_LABEL[kategori]}) tersimpan & siap digunakan di Produksi P2 dan BA serta KORAN.`,
    );
    setSaving(false);
    if (ok) resetCreateForm();
  }

  const openEdit = React.useCallback(
    (ord: Order) => {
      const ordItems = (snap?.order_items ?? []).filter((i) => i.order_id === ord.id);
      setEditingOrder(ord);
      setEditNoSpprb(ord.no_spprb);
      setEditNoNpp(ord.no_npp);
      setEditPelanggan(ord.pelanggan);
      setEditProyek(ord.proyek);
      setEditWilayah(ord.wilayah_penjualan || WILAYAH_OPTIONS[0]);
      setEditTanggalTerima(ord.tanggal_penerimaan_spprb || "");
      setEditKodeKlas((ord.kode_klasifikasi as KodeKlasifikasi) || "RT");
      setEditKategori(ord.kategori_sheet);
      setEditItems(
        ordItems.length
          ? ordItems.map((it) => ({
              key: it.id,
              id: it.id,
              kode_sumber_daya: it.kode_sumber_daya,
              type_produk: it.type_produk,
              qty_spprb: String(it.qty_spprb),
              harga_satuan: it.harga_satuan !== null && it.harga_satuan !== undefined && it.harga_satuan > 0
                ? String(it.harga_satuan)
                : ord.harga_satuan && ord.harga_satuan > 0
                  ? String(ord.harga_satuan)
                  : "",
              prod_sd_minggu_lalu: it.prod_sd_minggu_lalu,
              dist_sd_minggu_lalu: it.dist_sd_minggu_lalu,
            }))
          : [emptyItem()],
      );
    },
    [snap?.order_items],
  );

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrder) return;
    const validItems = editItems.filter((i) => i.type_produk.trim() && (Number(i.qty_spprb) || 0) > 0);
    if (!editNoSpprb.trim() || !editNoNpp.trim() || !editPelanggan.trim() || !validItems.length) {
      toast("Lengkapi No. SPPrB, No. NPP, Pelanggan, dan minimal 1 Type Produk dengan Qty > 0.", "err");
      return;
    }
    const totalQtyValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0), 0);
    const totalNilaiValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0) * Math.max(0, Number(i.harga_satuan) || 0), 0);
    const avgHarga = totalQtyValid > 0 && totalNilaiValid > 0 ? Math.round(totalNilaiValid / totalQtyValid) : 0;

    setSavingEdit(true);
    const ok = await dispatch(
      {
        op: "updateOrder",
        id: editingOrder.id,
        order: {
          no_npp: editNoNpp.trim(),
          no_spprb: editNoSpprb.trim(),
          pelanggan: editPelanggan.trim(),
          proyek: editProyek.trim() || editPelanggan.trim(),
          wilayah_penjualan: editWilayah,
          kode_klasifikasi: editKodeKlas,
          kategori_sheet: editKategori,
          tanggal_penerimaan_spprb: editTanggalTerima || null,
          harga_satuan: avgHarga > 0 ? avgHarga : null,
        },
        items: validItems.map((i) => ({
          id: i.id,
          kode_sumber_daya: i.kode_sumber_daya.trim() || "-",
          type_produk: i.type_produk.trim(),
          qty_spprb: Math.round(Number(i.qty_spprb) || 0),
          harga_satuan: i.harga_satuan !== "" && Number(i.harga_satuan) > 0 ? Math.max(0, Number(i.harga_satuan)) : null,
          prod_sd_minggu_lalu: i.prod_sd_minggu_lalu ?? 0,
          dist_sd_minggu_lalu: i.dist_sd_minggu_lalu ?? 0,
        })),
      },
      `SPPrB ${editNoSpprb.trim()} berhasil diperbarui.`,
    );
    setSavingEdit(false);
    if (ok) setEditingOrder(null);
  }

  const columns: ColumnDef<Order, unknown>[] = React.useMemo(
    () => [
      { id: "npp", header: "No. NPP", accessorKey: "no_npp", cell: (c) => <span className="num font-bold text-navy">{c.getValue() as string}</span> },
      {
        id: "spprb", header: "No. SPPrB & Klasifikasi", accessorKey: "no_spprb",
        cell: ({ row }) => (
          <div>
            <div className="num font-semibold text-ink">{row.original.no_spprb || "–"}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1">
              <Badge tone="blue">{row.original.kode_klasifikasi}</Badge>
              <Badge tone="outline">{KATEGORI_LABEL[row.original.kategori_sheet]}</Badge>
            </div>
          </div>
        ),
      },
      {
        id: "pelanggan", header: "Pelanggan & Proyek", accessorKey: "pelanggan",
        cell: ({ row }) => (
          <div className="max-w-md">
            <div className="font-semibold text-ink">{row.original.pelanggan || "–"}</div>
            <div className="line-clamp-2 text-[11px] text-muted">{row.original.proyek || "–"}</div>
          </div>
        ),
      },
      { id: "wilayah", header: "Wilayah", accessorFn: (r) => r.wilayah_penjualan ?? "–" },
      { id: "tgl", header: "Tgl SPPrB", accessorFn: (r) => r.tanggal_penerimaan_spprb ?? "", cell: (c) => <span className="num">{fmtDate(c.getValue() as string)}</span> },
      {
        id: "items", header: "Item / Qty / Nilai", accessorFn: (r) => itemsSummary.qty.get(r.id) ?? 0,
        meta: { headerClassName: "text-right" },
        cell: ({ row }) => {
          const val = itemsSummary.nilai.get(row.original.id) ?? 0;
          return (
            <div className="num text-right">
              <div className="font-bold text-navy">{fmtNum(itemsSummary.qty.get(row.original.id) ?? 0)} btg</div>
              <div className="text-[11px] text-muted">{itemsSummary.count.get(row.original.id) ?? 0} type</div>
              {val > 0 ? <div className="text-[10px] font-semibold text-wika-dark">{fmtRp(val)}</div> : null}
            </div>
          );
        },
      },
      {
        id: "act", header: "Aksi", enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openEdit(row.original)}
              className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
              aria-label="Edit SPPrB"
              title="Edit SPPrB"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Hapus SPPrB ${row.original.no_spprb || row.original.no_npp} beserta seluruh itemnya?`)) {
                  dispatch({ op: "deleteOrder", id: row.original.id }, "SPPrB dihapus.");
                }
              }}
              className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
              aria-label="Hapus SPPrB"
              title="Hapus SPPrB"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [itemsSummary, dispatch, openEdit],
  );

  const klasInfo = KLASIFIKASI[kodeKlas];
  const editKlasInfo = KLASIFIKASI[editKodeKlas];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Input SPPrB"
        subtitle="Pendaftaran SPPrB baru & multi-item produk dengan auto-klasifikasi tipe produk (PO/PI/RT/HD/BR/RY/MR/OT)."
      />

      {/* Form Input SPPrB Baru */}
      <Card className="border-wika/30">
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-2">
            <FilePlus2 className="size-4 text-wika" />
            <CardTitle>Form Pendaftaran SPPrB Baru</CardTitle>
            <Badge tone="blue" className="text-[10px]">
              <Sparkles className="size-3" /> Auto-Klasifikasi Produk
            </Badge>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={resetCreateForm}>
            <RotateCcw className="size-3.5" /> Reset Form
          </Button>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="No. SPPrB *" hint="Auto-deteksi PO/PI/RT/HD/BR/RY/MR/OT">
                <Input value={noSpprb} onChange={(e) => setNoSpprb(e.target.value)} placeholder="160/RT/SPPRB/VI/WP-V/2026/P04" className="num" required />
              </Field>
              <Field label="No. NPP *">
                <Input value={noNpp} onChange={(e) => setNoNpp(e.target.value)} placeholder="26.1E.1480.BF" className="num" required />
              </Field>
              <Field label="Pelanggan *">
                <Input value={pelanggan} onChange={(e) => setPelanggan(e.target.value)} placeholder="CRBC-WIKA-PP-JO / PT PLN" required />
              </Field>
              <Field label="Nama Proyek *">
                <Input value={proyek} onChange={(e) => setProyek(e.target.value)} placeholder="Toll Semarang Demak Seksi 1B" required />
              </Field>
            </div>

            {/* Auto-Classifier Box */}
            <div className="grid gap-3 rounded-lg border border-wika/25 bg-wika-soft/50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Kode Klasifikasi">
                <Select
                  value={kodeKlas}
                  onChange={(e) => {
                    const k = e.target.value as KodeKlasifikasi;
                    setKodeKlas(k);
                    if (KLASIFIKASI[k].sheetDefault) setKategori(KLASIFIKASI[k].sheetDefault!);
                    else if (kategori !== "TP_BULAT" && kategori !== "TP_KOTAK") setKategori("TP_BULAT");
                  }}
                >
                  {(Object.keys(KLASIFIKASI) as KodeKlasifikasi[]).map((k) => (
                    <option key={k} value={k}>{k} — {KLASIFIKASI[k].nama}</option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Routing Sheet Monitoring"
                hint={detectedKode ? `Terdeteksi otomatis (${detectedKode})` : kodeKlas === "PI" ? "Pilih TP Bulat atau TP Kotak" : "Otomatis sesuai klasifikasi"}
              >
                <Select value={kategori} onChange={(e) => setKategori(e.target.value as KategoriSheet)} disabled={klasInfo.sheetOptions.length === 1}>
                  {klasInfo.sheetOptions.map((s) => <option key={s} value={s}>{KATEGORI_LABEL[s]}</option>)}
                </Select>
              </Field>
              <Field label="Wilayah Penjualan">
                <Select value={wilayah} onChange={(e) => setWilayah(e.target.value)}>
                  {WILAYAH_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                </Select>
              </Field>
              <Field label="Tanggal Penerimaan SPPrB">
                <Input type="date" value={tanggalTerima} onChange={(e) => setTanggalTerima(e.target.value)} />
              </Field>
            </div>

            {/* Multi-Item Builder */}
            <div className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-navy">Daftar Item Produk SPPrB</span>
                <Button type="button" variant="soft" size="sm" onClick={() => setItems((p) => [...p, emptyItem()])}>
                  <Plus className="size-3.5" /> Tambah Item Produk
                </Button>
              </div>
              {items.map((it, idx) => {
                const sub = (Number(it.qty_spprb) || 0) * (Number(it.harga_satuan) || 0);
                return (
                  <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-md border border-line bg-slate-50/70 p-2.5">
                    <Field label={`Kode SD #${idx + 1}`} className="col-span-4 sm:col-span-2">
                      <Input
                        value={it.kode_sumber_daya}
                        onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, kode_sumber_daya: e.target.value } : x)))}
                        placeholder="BAA112PF15"
                        className="num min-h-9"
                      />
                    </Field>
                    <Field label="Type Produk *" className="col-span-8 sm:col-span-4">
                      <Input
                        value={it.type_produk}
                        onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, type_produk: e.target.value } : x)))}
                        placeholder="W.500.A.1000.L-18"
                        className="num min-h-9"
                        required
                      />
                    </Field>
                    <Field label="Qty SPPrB *" className="col-span-5 sm:col-span-2">
                      <NumInput
                        value={it.qty_spprb}
                        onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, qty_spprb: e.target.value } : x)))}
                        placeholder="100"
                        className="min-h-9"
                        required
                      />
                    </Field>
                    <Field
                      label="Harga Satuan (Rp/btg)"
                      hint={sub > 0 ? `Subtotal: ${fmtRp(sub)}` : undefined}
                      className="col-span-5 sm:col-span-3"
                    >
                      <NumInput
                        value={it.harga_satuan}
                        onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, harga_satuan: e.target.value } : x)))}
                        placeholder="2500000"
                        className="min-h-9"
                      />
                    </Field>
                    <div className="col-span-2 flex justify-end sm:col-span-1">
                      {items.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))}
                          className="rounded p-2 text-muted hover:bg-alert-soft hover:text-alert"
                          aria-label="Hapus item"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-wika/30 bg-wika-soft/70 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-navy">Total Nilai SPPrB (Qty × Harga Satuan)</span>
                <span className="num text-sm font-extrabold text-wika-dark">{fmtRp(createTotalNilai)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <Button type="submit" size="md" disabled={saving}>
                <CheckCheck className="size-4" /> {saving ? "Menyimpan…" : "Simpan SPPrB Baru"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Daftar SPPrB Terdaftar */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Daftar SPPrB Terdaftar</CardTitle>
            <p className="mt-0.5 text-xs text-muted">
              Cari, koreksi (edit), atau hapus SPPrB yang sudah tersimpan. Perubahan langsung tersinkron ke Produksi P2 &amp; BA, KORAN, dan Google Sheets.
            </p>
          </div>
          <Badge tone="navy" className="num">{fmtNum(snap?.orders.length ?? 0)} SPPrB</Badge>
        </CardHeader>
        <DataTable<Order>
          columns={columns}
          data={snap?.orders ?? []}
          searchText={(o) => `${o.no_npp} ${o.no_spprb} ${o.pelanggan} ${o.proyek} ${o.kode_klasifikasi} ${o.wilayah_penjualan ?? ""}`}
          searchPlaceholder="Cari NPP, No. SPPrB, Pelanggan, Proyek, Kode…"
          pageSize={25}
          getRowId={(o) => o.id}
          emptyText="Belum ada SPPrB terdaftar"
        />
      </Card>

      {/* Modal Edit SPPrB */}
      <Dialog
        open={Boolean(editingOrder)}
        onOpenChange={(o) => !o && setEditingOrder(null)}
        title={editingOrder ? `Edit SPPrB — ${editingOrder.no_spprb || editingOrder.no_npp}` : "Edit SPPrB"}
        description="Perbarui informasi SPPrB atau daftar item produk di dalamnya."
        className="max-w-3xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="No. SPPrB *">
              <Input value={editNoSpprb} onChange={(e) => setEditNoSpprb(e.target.value)} className="num" required />
            </Field>
            <Field label="No. NPP *">
              <Input value={editNoNpp} onChange={(e) => setEditNoNpp(e.target.value)} className="num" required />
            </Field>
          </div>

          <div className="grid gap-3 rounded-md border border-wika/25 bg-wika-soft/50 p-3 sm:grid-cols-2">
            <Field label="Kode Klasifikasi">
              <Select
                value={editKodeKlas}
                onChange={(e) => {
                  const k = e.target.value as KodeKlasifikasi;
                  setEditKodeKlas(k);
                  if (KLASIFIKASI[k].sheetDefault) setEditKategori(KLASIFIKASI[k].sheetDefault!);
                  else if (editKategori !== "TP_BULAT" && editKategori !== "TP_KOTAK") setEditKategori("TP_BULAT");
                }}
              >
                {(Object.keys(KLASIFIKASI) as KodeKlasifikasi[]).map((k) => (
                  <option key={k} value={k}>{k} — {KLASIFIKASI[k].nama}</option>
                ))}
              </Select>
            </Field>
            <Field label="Routing Sheet Monitoring">
              <Select value={editKategori} onChange={(e) => setEditKategori(e.target.value as KategoriSheet)} disabled={editKlasInfo.sheetOptions.length === 1}>
                {editKlasInfo.sheetOptions.map((s) => <option key={s} value={s}>{KATEGORI_LABEL[s]}</option>)}
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Pelanggan *"><Input value={editPelanggan} onChange={(e) => setEditPelanggan(e.target.value)} required /></Field>
            <Field label="Wilayah Penjualan">
              <Select value={editWilayah} onChange={(e) => setEditWilayah(e.target.value)}>
                {WILAYAH_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Nama Proyek *"><Input value={editProyek} onChange={(e) => setEditProyek(e.target.value)} required /></Field>

          <Field label="Tanggal Penerimaan SPPrB"><Input type="date" value={editTanggalTerima} onChange={(e) => setEditTanggalTerima(e.target.value)} /></Field>

          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-navy">Daftar Item Produk</span>
              <Button type="button" variant="soft" size="sm" onClick={() => setEditItems((p) => [...p, emptyItem()])}>
                <Plus className="size-3.5" /> Tambah Item
              </Button>
            </div>
            {editItems.map((it, idx) => {
              const sub = (Number(it.qty_spprb) || 0) * (Number(it.harga_satuan) || 0);
              return (
                <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-md border border-line bg-slate-50/70 p-2.5">
                  <Field label={`Kode SD #${idx + 1}`} className="col-span-4 sm:col-span-2">
                    <Input
                      value={it.kode_sumber_daya}
                      onChange={(e) => setEditItems((p) => p.map((x) => (x.key === it.key ? { ...x, kode_sumber_daya: e.target.value } : x)))}
                      className="num min-h-9"
                    />
                  </Field>
                  <Field label="Type Produk *" className="col-span-8 sm:col-span-4">
                    <Input
                      value={it.type_produk}
                      onChange={(e) => setEditItems((p) => p.map((x) => (x.key === it.key ? { ...x, type_produk: e.target.value } : x)))}
                      className="num min-h-9"
                      required
                    />
                  </Field>
                  <Field label="Qty SPPrB *" className="col-span-5 sm:col-span-2">
                    <NumInput
                      value={it.qty_spprb}
                      onChange={(e) => setEditItems((p) => p.map((x) => (x.key === it.key ? { ...x, qty_spprb: e.target.value } : x)))}
                      className="min-h-9"
                      required
                    />
                  </Field>
                  <Field
                    label="Harga Satuan (Rp/btg)"
                    hint={sub > 0 ? fmtRp(sub) : undefined}
                    className="col-span-5 sm:col-span-3"
                  >
                    <NumInput
                      value={it.harga_satuan}
                      onChange={(e) => setEditItems((p) => p.map((x) => (x.key === it.key ? { ...x, harga_satuan: e.target.value } : x)))}
                      placeholder="2500000"
                      className="min-h-9"
                    />
                  </Field>
                  <div className="col-span-2 flex justify-end sm:col-span-1">
                    {editItems.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setEditItems((p) => p.filter((x) => x.key !== it.key))}
                        className="rounded p-2 text-muted hover:bg-alert-soft hover:text-alert"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-wika/30 bg-wika-soft/70 px-3.5 py-2 text-xs">
              <span className="font-semibold text-navy">Total Nilai SPPrB (Qty × Harga Satuan)</span>
              <span className="num text-sm font-extrabold text-wika-dark">{fmtRp(editTotalNilai)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setEditingOrder(null)}>Batal</Button>
            <Button type="submit" disabled={savingEdit}>
              <CheckCheck className="size-4" /> {savingEdit ? "Menyimpan…" : "Simpan Perubahan"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
