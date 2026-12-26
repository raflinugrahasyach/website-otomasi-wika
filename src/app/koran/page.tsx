"use client";
import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList, Package, Pencil, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { DataTable } from "@/components/data-table";
import {
  Badge, Button, Card, Combobox, Dialog, Field, Input, NumInput, PageHeader, Segmented, Select, type ComboOption,
} from "@/components/ui/ui";
import { fmtDate, fmtDec, fmtNum, fmtRp } from "@/lib/format";
import { KATEGORI_LABEL, KLASIFIKASI, parseKodeFromSpprb, WILAYAH_OPTIONS } from "@/lib/wika";
import { titipanRows } from "@/lib/reports";
import type { KategoriSheet, KodeKlasifikasi, Order, StockTitipan } from "@/lib/types";

type Tab = "SPPRB" | "TITIPAN";

interface ItemDraft {
  id?: string;
  key: string;
  kode_sumber_daya: string;
  type_produk: string;
  qty_spprb: string;
  harga_satuan: string;
  prod_sd_minggu_lalu: string;
  dist_sd_minggu_lalu: string;
}

let itemSeq = 1;
const emptyItem = (key?: string): ItemDraft => ({
  key: key ?? `item-k-${++itemSeq}`,
  kode_sumber_daya: "",
  type_produk: "",
  qty_spprb: "",
  harga_satuan: "",
  prod_sd_minggu_lalu: "0",
  dist_sd_minggu_lalu: "0",
});

export default function KoranPage() {
  const { snap, dispatch, toast } = useData();
  const [tab, setTab] = React.useState<Tab>("SPPRB");
  const [openOrder, setOpenOrder] = React.useState(false);
  const [editingOrder, setEditingOrder] = React.useState<Order | null>(null);
  const [openBat, setOpenBat] = React.useState(false);
  const [editingBat, setEditingBat] = React.useState<StockTitipan | null>(null);

  // SPPrB Order Creator / Editor state
  const [noNpp, setNoNpp] = React.useState("");
  const [noSpprb, setNoSpprb] = React.useState("");
  const [pelanggan, setPelanggan] = React.useState("");
  const [proyek, setProyek] = React.useState("");
  const [wilayah, setWilayah] = React.useState(WILAYAH_OPTIONS[0]);
  const [tanggalTerima, setTanggalTerima] = React.useState("2026-11-24");
  const [jalurDefault, setJalurDefault] = React.useState("");
  const [kodeKlas, setKodeKlas] = React.useState<KodeKlasifikasi>("RT");
  const [kategori, setKategori] = React.useState<KategoriSheet>("PRACETAK");
  const [items, setItems] = React.useState<ItemDraft[]>(() => [emptyItem("item-0")]);
  const [savingOrder, setSavingOrder] = React.useState(false);

  // Auto-classifier from No. SPPrB (when creating new)
  const detectedKode = React.useMemo(() => parseKodeFromSpprb(noSpprb), [noSpprb]);
  React.useEffect(() => {
    if (!detectedKode || editingOrder) return;
    setKodeKlas(detectedKode);
    const info = KLASIFIKASI[detectedKode];
    if (info.sheetDefault) {
      setKategori(info.sheetDefault);
    } else if (detectedKode === "PI" && kategori !== "TP_BULAT" && kategori !== "TP_KOTAK") {
      setKategori("TP_BULAT");
    }
  }, [detectedKode, kategori, editingOrder]);

  // Add / Edit BAT modal state
  const [batItemId, setBatItemId] = React.useState("");
  const [batNomor, setBatNomor] = React.useState("");
  const [batTanggal, setBatTanggal] = React.useState("2026-11-24");
  const [batQty, setBatQty] = React.useState("");
  const [batVol, setBatVol] = React.useState("");
  const [batNilai, setBatNilai] = React.useState("");
  const [savingBat, setSavingBat] = React.useState(false);

  const itemsByOrder = React.useMemo(() => {
    const m = new Map<string, number>();
    const q = new Map<string, number>();
    (snap?.order_items ?? []).forEach((i) => {
      m.set(i.order_id, (m.get(i.order_id) ?? 0) + 1);
      q.set(i.order_id, (q.get(i.order_id) ?? 0) + (i.qty_spprb || 0));
    });
    return { count: m, qty: q };
  }, [snap]);

  const orderMap = React.useMemo(() => new Map((snap?.orders ?? []).map((o) => [o.id, o])), [snap]);

  const itemComboOptions: ComboOption[] = React.useMemo(() => {
    return (snap?.order_items ?? []).map((it) => {
      const o = orderMap.get(it.order_id);
      return {
        value: it.id,
        label: `${it.type_produk} (${it.kode_sumber_daya})`,
        sub: o ? `${o.no_npp} • ${o.pelanggan} • ${o.proyek}` : "",
        search: `${it.type_produk} ${it.kode_sumber_daya} ${o?.no_npp ?? ""} ${o?.pelanggan ?? ""} ${o?.proyek ?? ""}`,
      };
    });
  }, [snap, orderMap]);

  const refDate = snap?.meta.as_of ?? "2026-11-24";
  const titipanData = React.useMemo(() => (snap ? titipanRows(snap, refDate) : []), [snap, refDate]);

  const agingSummary = React.useMemo(() => {
    let green = 0, amber = 0, red = 0, totalSisa = 0;
    titipanData.forEach((r) => {
      totalSisa += r.sisa;
      if (r.aging.tone === "green") green += r.sisa;
      else if (r.aging.tone === "amber") amber += r.sisa;
      else red += r.sisa;
    });
    return { green, amber, red, totalSisa };
  }, [titipanData]);

  function openCreateOrderModal() {
    setEditingOrder(null);
    setNoNpp("");
    setNoSpprb("");
    setPelanggan("");
    setProyek("");
    setWilayah(WILAYAH_OPTIONS[0]);
    setTanggalTerima("2026-11-24");
    setJalurDefault("");
    setKodeKlas("RT");
    setKategori("PRACETAK");
    setItems([emptyItem()]);
    setOpenOrder(true);
  }

  const openEditOrderModal = React.useCallback(
    (ord: Order) => {
      const ordItems = (snap?.order_items ?? []).filter((i) => i.order_id === ord.id);
      setEditingOrder(ord);
      setNoNpp(ord.no_npp);
      setNoSpprb(ord.no_spprb);
      setPelanggan(ord.pelanggan);
      setProyek(ord.proyek);
      setWilayah(ord.wilayah_penjualan ?? WILAYAH_OPTIONS[0]);
      setTanggalTerima(ord.tanggal_penerimaan_spprb ?? "2026-11-24");
      setJalurDefault(ord.jalur_default ?? "");
      setKodeKlas((ord.kode_klasifikasi in KLASIFIKASI ? ord.kode_klasifikasi : "OT") as KodeKlasifikasi);
      setKategori(ord.kategori_sheet);
      setItems(
        ordItems.length
          ? ordItems.map((i) => ({
              id: i.id,
              key: i.id,
              kode_sumber_daya: i.kode_sumber_daya,
              type_produk: i.type_produk,
              qty_spprb: String(i.qty_spprb),
              harga_satuan: i.harga_satuan !== null && i.harga_satuan !== undefined && i.harga_satuan > 0
                ? String(i.harga_satuan)
                : ord.harga_satuan && ord.harga_satuan > 0
                  ? String(ord.harga_satuan)
                  : "",
              prod_sd_minggu_lalu: String(i.prod_sd_minggu_lalu),
              dist_sd_minggu_lalu: String(i.dist_sd_minggu_lalu),
            }))
          : [emptyItem()],
      );
      setOpenOrder(true);
    },
    [snap?.order_items],
  );

  function openCreateBatModal() {
    setEditingBat(null);
    setBatItemId("");
    setBatNomor("");
    setBatTanggal("2026-11-24");
    setBatQty("");
    setBatVol("");
    setBatNilai("");
    setOpenBat(true);
  }

  const openEditBatModal = React.useCallback((rec: StockTitipan) => {
    setEditingBat(rec);
    setBatItemId(rec.order_item_id);
    setBatNomor(rec.nomor_bat);
    setBatTanggal(rec.tanggal_bat);
    setBatQty(String(rec.qty_awal));
    setBatVol(rec.volume_m3 !== null ? String(rec.volume_m3) : "");
    setBatNilai(rec.nilai_rp !== null ? String(rec.nilai_rp) : "");
    setOpenBat(true);
  }, []);

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    const validItems = items.filter((i) => i.type_produk.trim() && (Number(i.qty_spprb) || 0) >= 0);
    if (!noNpp.trim() || !pelanggan.trim() || !validItems.length) {
      toast("Lengkapi No. NPP, Pelanggan, dan minimal 1 Type Produk.", "err");
      return;
    }
    const totalQtyValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0), 0);
    const totalNilaiValid = validItems.reduce((s, i) => s + Math.round(Number(i.qty_spprb) || 0) * Math.max(0, Number(i.harga_satuan) || 0), 0);
    const avgHarga = totalQtyValid > 0 && totalNilaiValid > 0 ? Math.round(totalNilaiValid / totalQtyValid) : 0;

    setSavingOrder(true);
    let ok = false;
    if (editingOrder) {
      ok = await dispatch(
        {
          op: "updateOrder",
          id: editingOrder.id,
          order: {
            no_npp: noNpp.trim(),
            no_spprb: noSpprb.trim(),
            pelanggan: pelanggan.trim(),
            proyek: proyek.trim(),
            wilayah_penjualan: wilayah,
            kode_klasifikasi: kodeKlas,
            kategori_sheet: kategori,
            tanggal_penerimaan_spprb: tanggalTerima || null,
            jalur_default: jalurDefault.trim() || null,
            harga_satuan: avgHarga > 0 ? avgHarga : null,
          },
          items: validItems.map((i) => ({
            id: i.id,
            kode_sumber_daya: i.kode_sumber_daya.trim() || "-",
            type_produk: i.type_produk.trim(),
            qty_spprb: Math.round(Number(i.qty_spprb) || 0),
            harga_satuan: i.harga_satuan !== "" && Number(i.harga_satuan) > 0 ? Math.max(0, Number(i.harga_satuan)) : null,
            prod_sd_minggu_lalu: Math.round(Number(i.prod_sd_minggu_lalu) || 0),
            dist_sd_minggu_lalu: Math.round(Number(i.dist_sd_minggu_lalu) || 0),
          })),
        },
        `Pesanan ${noSpprb.trim() || noNpp.trim()} berhasil diperbarui & Monitoring terkalkulasi ulang.`,
      );
    } else {
      ok = await dispatch(
        {
          op: "createOrder",
          order: {
            no_npp: noNpp.trim(),
            no_spprb: noSpprb.trim(),
            pelanggan: pelanggan.trim(),
            proyek: proyek.trim(),
            wilayah_penjualan: wilayah,
            kode_klasifikasi: kodeKlas,
            kategori_sheet: kategori,
            tanggal_penerimaan_spprb: tanggalTerima || null,
            jalur_default: jalurDefault.trim() || null,
            harga_satuan: avgHarga > 0 ? avgHarga : null,
          },
          items: validItems.map((i) => ({
            kode_sumber_daya: i.kode_sumber_daya.trim() || "-",
            type_produk: i.type_produk.trim(),
            qty_spprb: Math.round(Number(i.qty_spprb) || 0),
            prod_sd_minggu_lalu: Math.round(Number(i.prod_sd_minggu_lalu) || 0),
            dist_sd_minggu_lalu: Math.round(Number(i.dist_sd_minggu_lalu) || 0),
            volume_m3_per_unit: null,
            harga_satuan: i.harga_satuan !== "" && Number(i.harga_satuan) > 0 ? Math.max(0, Number(i.harga_satuan)) : null,
          })),
        },
        `Pesanan SPPrB ${noSpprb.trim()} ditambahkan ke kategori ${KATEGORI_LABEL[kategori]}.`,
      );
    }
    setSavingOrder(false);
    if (ok) {
      setOpenOrder(false);
      setEditingOrder(null);
    }
  }

  async function submitBat(e: React.FormEvent) {
    e.preventDefault();
    if (!batNomor.trim() || !(Number(batQty) >= 0)) {
      toast("Isi Nomor BAT dan Qty Awal.", "err");
      return;
    }
    setSavingBat(true);
    let ok = false;
    if (editingBat) {
      ok = await dispatch(
        {
          op: "updateStockTitipan",
          id: editingBat.id,
          patch: {
            nomor_bat: batNomor.trim(),
            tanggal_bat: batTanggal,
            qty_awal: Math.round(Number(batQty) || 0),
            volume_m3: batVol !== "" ? Number(batVol) : null,
            nilai_rp: batNilai !== "" ? Number(batNilai) : null,
          },
        },
        `Stock Titipan ${batNomor.trim()} berhasil diperbarui.`,
      );
    } else {
      if (!batItemId) {
        toast("Pilih item produk terlebih dahulu.", "err");
        setSavingBat(false);
        return;
      }
      ok = await dispatch(
        {
          op: "addStockTitipan",
          records: [{
            order_item_id: batItemId,
            nomor_bat: batNomor.trim(),
            tanggal_bat: batTanggal,
            qty_awal: Math.round(Number(batQty) || 0),
            volume_m3: batVol ? Number(batVol) : null,
            nilai_rp: batNilai ? Number(batNilai) : null,
          }],
        },
        `Stock Titipan ${batNomor.trim()} tersimpan.`,
      );
    }
    setSavingBat(false);
    if (ok) {
      setOpenBat(false);
      setEditingBat(null);
    }
  }

  const orderCols: ColumnDef<Order, unknown>[] = React.useMemo(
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
        id: "items", header: "Item / Qty", accessorFn: (r) => itemsByOrder.qty.get(r.id) ?? 0,
        meta: { headerClassName: "text-right" },
        cell: ({ row }) => (
          <div className="num text-right">
            <div className="font-bold text-navy">{fmtNum(itemsByOrder.qty.get(row.original.id) ?? 0)} btg</div>
            <div className="text-[11px] text-muted">{itemsByOrder.count.get(row.original.id) ?? 0} type</div>
          </div>
        ),
      },
      {
        id: "act", header: "Aksi", enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openEditOrderModal(row.original)}
              className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
              title="Edit pesanan & item"
              aria-label="Edit pesanan"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Hapus pesanan ${row.original.no_npp} beserta seluruh itemnya?`)) {
                  dispatch({ op: "deleteOrder", id: row.original.id }, "Pesanan dihapus.");
                }
              }}
              className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
              title="Hapus pesanan"
              aria-label="Hapus pesanan"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [itemsByOrder, dispatch, openEditOrderModal],
  );

  type TitRow = (typeof titipanData)[number];
  const titipanCols: ColumnDef<TitRow, unknown>[] = React.useMemo(
    () => [
      { id: "bat", header: "Nomor BAT", accessorFn: (r) => r.rec.nomor_bat, cell: (c) => <span className="num font-bold text-navy">{c.getValue() as string}</span> },
      {
        id: "pel", header: "Pelanggan & Proyek", accessorFn: (r) => r.order?.pelanggan ?? "",
        cell: ({ row }) => (
          <div className="max-w-xs">
            <div className="font-semibold text-ink">{row.original.order?.pelanggan ?? "–"}</div>
            <div className="num text-[10px] text-muted">{row.original.order?.no_npp ?? "–"}</div>
            <div className="line-clamp-1 text-[11px] text-muted">{row.original.order?.proyek ?? "–"}</div>
          </div>
        ),
      },
      { id: "type", header: "Type Produk", accessorFn: (r) => r.item?.type_produk ?? "–", cell: (c) => <span className="num text-[11px] font-medium">{c.getValue() as string}</span> },
      { id: "tgl", header: "Tgl BAT", accessorFn: (r) => r.rec.tanggal_bat, cell: (c) => <span className="num">{fmtDate(c.getValue() as string)}</span> },
      { id: "awal", header: "Qty Awal", accessorFn: (r) => r.rec.qty_awal, meta: { headerClassName: "text-right" }, cell: (c) => <span className="num block text-right">{fmtNum(c.getValue() as number)}</span> },
      { id: "dist", header: "Terdistribusi", accessorFn: (r) => r.terdistribusi, meta: { headerClassName: "text-right" }, cell: (c) => <span className="num block text-right text-muted">{fmtNum(c.getValue() as number)}</span> },
      { id: "sisa", header: "Sisa Titipan", accessorFn: (r) => r.sisa, meta: { headerClassName: "text-right" }, cell: (c) => <span className="num block text-right font-bold text-navy">{fmtNum(c.getValue() as number)}</span> },
      { id: "vol", header: "Vol (m³)", accessorFn: (r) => r.volume ?? 0, meta: { headerClassName: "text-right" }, cell: ({ row }) => <span className="num block text-right">{row.original.volume !== null ? fmtDec(row.original.volume) : "–"}</span> },
      { id: "nilai", header: "Nilai (Rp)", accessorFn: (r) => r.nilai ?? 0, meta: { headerClassName: "text-right" }, cell: ({ row }) => <span className="num block text-right">{row.original.nilai !== null ? fmtRp(row.original.nilai) : "–"}</span> },
      {
        id: "aging", header: "Aging", accessorFn: (r) => r.aging.days,
        cell: ({ row }) => {
          const a = row.original.aging;
          return (
            <div className="flex items-center gap-1.5">
              <Badge tone={a.tone}>{a.label}</Badge>
              <span className="num text-[10px] text-muted">{fmtNum(a.days)} hr</span>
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
              onClick={() => openEditBatModal(row.original.rec)}
              className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
              title="Edit BAT Titipan"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Hapus catatan Stock Titipan ${row.original.rec.nomor_bat}?`)) {
                  dispatch({ op: "deleteStockTitipan", ids: [row.original.rec.id] }, "Catatan BAT Titipan dihapus.");
                }
              }}
              className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
              title="Hapus BAT Titipan"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [dispatch, openEditBatModal],
  );

  const klasInfo = KLASIFIKASI[kodeKlas];

  return (
    <div className="space-y-4">
      <PageHeader
        title="KORAN"
        subtitle="Master Pesanan (SPPrB), Auto-Classifier kode produk (PO/PI/RT/HD/BR/RY/MR/OT), & pelacakan aging Stock Titipan (BAT)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={openCreateBatModal}><Package className="size-4" /> Catat BAT Titipan</Button>
            <Button variant="primary" onClick={openCreateOrderModal}><Plus className="size-4" /> Buat Pesanan SPPrB</Button>
          </div>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "SPPRB", label: "KORAN — Pesanan (SPPrB)", count: snap?.orders.length ?? 0 },
              { value: "TITIPAN", label: "Stock Titipan (BAT)", count: titipanData.length },
            ]}
          />
          {tab === "TITIPAN" ? (
            <div className="num flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="green">&lt; 30 Hari: {fmtNum(agingSummary.green)} btg</Badge>
              <Badge tone="amber">30–60 Hari: {fmtNum(agingSummary.amber)} btg</Badge>
              <Badge tone="red">&gt; 60 Hari: {fmtNum(agingSummary.red)} btg</Badge>
            </div>
          ) : null}
        </div>

        {tab === "SPPRB" ? (
          <DataTable<Order>
            columns={orderCols}
            data={snap?.orders ?? []}
            searchText={(o) => `${o.no_npp} ${o.no_spprb} ${o.pelanggan} ${o.proyek} ${o.kode_klasifikasi} ${o.wilayah_penjualan ?? ""}`}
            searchPlaceholder="Cari NPP, SPPrB, Pelanggan, Proyek, Kode…"
            pageSize={25}
            getRowId={(o) => o.id}
            emptyText="Belum ada pesanan"
          />
        ) : (
          <DataTable<TitRow>
            columns={titipanCols}
            data={titipanData}
            searchText={(r) => `${r.rec.nomor_bat} ${r.order?.no_npp ?? ""} ${r.order?.pelanggan ?? ""} ${r.order?.proyek ?? ""} ${r.item?.type_produk ?? ""}`}
            searchPlaceholder="Cari Nomor BAT, NPP, Pelanggan, Type Produk…"
            pageSize={25}
            getRowId={(r) => r.rec.id}
            defaultSorting={[{ id: "aging", desc: true }]}
            emptyText="Belum ada data Stock Titipan"
          />
        )}
      </Card>

      {/* Create / Edit SPPrB Order Dialog */}
      <Dialog
        open={openOrder}
        onOpenChange={(o) => { setOpenOrder(o); if (!o) setEditingOrder(null); }}
        title={editingOrder ? `Edit Pesanan SPPrB — ${editingOrder.no_npp}` : "Buat Pesanan SPPrB Baru"}
        description={editingOrder ? "Ubah detail pesanan & item produk langsung dari web." : "Ketik No. SPPrB untuk mendeteksi kode klasifikasi produk & routing sheet otomatis."}
        className="max-w-3xl"
      >
        <form onSubmit={submitOrder} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="No. SPPrB" hint="Contoh: 160/RT/SPPRB/VI/WP-V/2026/P04 atau 103/PI/SPPRB/X/SA-V/2026/P02">
              <Input value={noSpprb} onChange={(e) => setNoSpprb(e.target.value)} placeholder="160/RT/SPPRB/VI/WP-V/2026/P04" className="num" />
            </Field>
            <Field label="No. NPP *">
              <Input value={noNpp} onChange={(e) => setNoNpp(e.target.value)} placeholder="26.1E.1480.BF" className="num" required />
            </Field>
          </div>

          <div className="rounded-md border border-wika/30 bg-wika-soft/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-wika-dark">
                <Sparkles className="size-4" />
                {detectedKode ? `Auto-Classifier Terdeteksi: Kode ${detectedKode}` : "Klasifikasi Produk Plant 2F"}
              </div>
              <Badge tone="navy">{klasInfo.nama}</Badge>
            </div>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              <Field label="Kode Klasifikasi">
                <Select value={kodeKlas} onChange={(e) => {
                  const k = e.target.value as KodeKlasifikasi;
                  setKodeKlas(k);
                  if (KLASIFIKASI[k].sheetDefault) setKategori(KLASIFIKASI[k].sheetDefault!);
                  else if (kategori !== "TP_BULAT" && kategori !== "TP_KOTAK") setKategori("TP_BULAT");
                }}>
                  {(Object.keys(KLASIFIKASI) as KodeKlasifikasi[]).map((k) => (
                    <option key={k} value={k}>{k} — {KLASIFIKASI[k].nama}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Routing Sheet Monitoring" hint={kodeKlas === "PI" ? "Untuk PI (PC Piles), pilih TP Bulat atau TP Kotak." : "Otomatis sesuai kode klasifikasi."}>
                <Select value={kategori} onChange={(e) => setKategori(e.target.value as KategoriSheet)} disabled={klasInfo.sheetOptions.length === 1}>
                  {klasInfo.sheetOptions.map((s) => <option key={s} value={s}>{KATEGORI_LABEL[s]}</option>)}
                </Select>
              </Field>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Pelanggan *"><Input value={pelanggan} onChange={(e) => setPelanggan(e.target.value)} placeholder="Nama Pelanggan / JO" required /></Field>
            <Field label="Wilayah Penjualan">
              <Select value={wilayah} onChange={(e) => setWilayah(e.target.value)}>
                {(WILAYAH_OPTIONS.includes(wilayah) ? WILAYAH_OPTIONS : [wilayah, ...WILAYAH_OPTIONS]).map((w) => <option key={w} value={w}>{w}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Nama Proyek"><Input value={proyek} onChange={(e) => setProyek(e.target.value)} placeholder="Nama Proyek" /></Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal Penerimaan SPPrB"><Input type="date" value={tanggalTerima} onChange={(e) => setTanggalTerima(e.target.value)} /></Field>
            <Field label="Jalur Default (opsional)"><Input value={jalurDefault} onChange={(e) => setJalurDefault(e.target.value)} placeholder="Mis. JL 8" /></Field>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-navy">Daftar Item Produk (SPPrB)</span>
              <Button type="button" variant="soft" size="sm" onClick={() => setItems((p) => [...p, emptyItem()])}><Plus className="size-3.5" /> Tambah Item</Button>
            </div>
            {items.map((it, idx) => {
              const sub = (Number(it.qty_spprb) || 0) * (Number(it.harga_satuan) || 0);
              return (
                <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-md border border-line bg-slate-50/70 p-2.5">
                  <Field label={`Kode SD #${idx + 1}`} className="col-span-4 sm:col-span-2">
                    <Input value={it.kode_sumber_daya} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, kode_sumber_daya: e.target.value } : x)))} placeholder="BAA112PF15" className="num min-h-9" />
                  </Field>
                  <Field label="Type Produk *" className="col-span-8 sm:col-span-3">
                    <Input value={it.type_produk} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, type_produk: e.target.value } : x)))} placeholder="W.500.A.1000.L-18" className="num min-h-9" required />
                  </Field>
                  <Field label="Qty SPPrB" className="col-span-4 sm:col-span-1">
                    <NumInput value={it.qty_spprb} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, qty_spprb: e.target.value } : x)))} placeholder="100" className="min-h-9 px-1.5" required />
                  </Field>
                  <Field label="Harga (Rp/btg)" hint={sub > 0 ? fmtRp(sub) : undefined} className="col-span-8 sm:col-span-3">
                    <NumInput value={it.harga_satuan} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, harga_satuan: e.target.value } : x)))} placeholder="2500000" className="min-h-9" />
                  </Field>
                  <Field label="Prod LL" className="col-span-5 sm:col-span-1">
                    <NumInput value={it.prod_sd_minggu_lalu} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, prod_sd_minggu_lalu: e.target.value } : x)))} className="min-h-9 px-1.5" />
                  </Field>
                  <Field label="Dist LL" className="col-span-5 sm:col-span-1">
                    <NumInput value={it.dist_sd_minggu_lalu} onChange={(e) => setItems((p) => p.map((x) => (x.key === it.key ? { ...x, dist_sd_minggu_lalu: e.target.value } : x)))} className="min-h-9 px-1.5" />
                  </Field>
                  <div className="col-span-2 flex justify-end sm:col-span-1">
                    {items.length > 1 ? (
                      <button type="button" onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))} className="rounded p-2 text-muted hover:bg-alert-soft hover:text-alert" aria-label="Hapus item">
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-wika/30 bg-wika-soft/70 px-3.5 py-2 text-xs">
              <span className="font-semibold text-navy">Total Nilai SPPrB (Qty × Harga Satuan)</span>
              <span className="num text-sm font-extrabold text-wika-dark">
                {fmtRp(items.reduce((s, i) => s + (Number(i.qty_spprb) || 0) * (Number(i.harga_satuan) || 0), 0))}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setOpenOrder(false)}>Batal</Button>
            <Button type="submit" disabled={savingOrder}>
              {editingOrder ? <Save className="size-4" /> : <ClipboardList className="size-4" />}
              {savingOrder ? "Menyimpan…" : editingOrder ? "Simpan Perubahan" : "Simpan Pesanan SPPrB"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Add / Edit Stock Titipan BAT Dialog */}
      <Dialog
        open={openBat}
        onOpenChange={(o) => { setOpenBat(o); if (!o) setEditingBat(null); }}
        title={editingBat ? `Edit Stock Titipan — ${editingBat.nomor_bat}` : "Catat Stock Titipan (BAT Baru)"}
        description="Registrasi atau koreksi Berita Acara Penitipan barang jadi di yard Plant 2F Pasuruan."
      >
        <form onSubmit={submitBat} className="space-y-3">
          {!editingBat ? (
            <Field label="Item Produk *">
              <Combobox options={itemComboOptions} value={batItemId} onChange={setBatItemId} placeholder="Cari Type Produk, NPP, atau Pelanggan…" />
            </Field>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nomor BAT *"><Input value={batNomor} onChange={(e) => setBatNomor(e.target.value)} placeholder="033/BAT/1E/11/2026" className="num" required /></Field>
            <Field label="Tanggal BAT *"><Input type="date" value={batTanggal} onChange={(e) => setBatTanggal(e.target.value)} required /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Qty Awal (btg) *"><NumInput value={batQty} onChange={(e) => setBatQty(e.target.value)} placeholder="20" required /></Field>
            <Field label="Volume (m³)"><Input type="number" step="0.01" value={batVol} onChange={(e) => setBatVol(e.target.value)} placeholder="12.5" className="num" /></Field>
            <Field label="Nilai (Rp)"><NumInput value={batNilai} onChange={(e) => setBatNilai(e.target.value)} placeholder="45000000" /></Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setOpenBat(false)}>Batal</Button>
            <Button type="submit" disabled={savingBat}>
              {editingBat ? <Save className="size-4" /> : <Package className="size-4" />}
              {savingBat ? "Menyimpan…" : editingBat ? "Simpan Perubahan" : "Simpan BAT"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
