"use client";
import * as React from "react";
import {
  CheckCheck, CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck, ClipboardList, Factory, Pencil, Plus, Printer, RotateCcw, Save, ShieldCheck, Sparkles, Trash2,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton } from "@/components/controls";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Dialog, EmptyState, Field, HoverCombobox, HoverDropdown, Input, NumInput, PageHeader, Select, type ComboOption,
} from "@/components/ui/ui";
import { FormP2PrintSheet, type P2PrintGroup } from "@/components/form-p2-print";
import { dayName, fmtDate, fmtNum, fmtSigned } from "@/lib/format";
import { KATEGORI_LABEL, KLASIFIKASI, parseKodeFromSpprb, weekOf, WILAYAH_OPTIONS } from "@/lib/wika";
import type { KategoriSheet, KodeKlasifikasi, ProductionLog, Shift, StatusApproval } from "@/lib/types";
import { cn } from "@/lib/cn";

const DRAFT_KEY = "pcp-p2-draft-v2";
const JALUR_LIST = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const SHIFT_LABEL: Record<Shift, string> = { P: "Pagi (P)", S: "Siang (S)", M: "Malam (M)" };

interface DraftLine {
  key: string;
  order_id: string;
  proyek_filter: string;
  order_item_id: string;
  ra: string;
  ri: string;
  keterangan: string;
}

interface DraftState {
  tanggal: string;
  jalurBase: string;
  shift: Shift;
  namaKkr: string;
  lines: DraftLine[];
}

interface QuickSpprbItem {
  key: string;
  kode_sumber_daya: string;
  type_produk: string;
  qty_spprb: string;
}

let lineSeq = 1;
const emptyLine = (key?: string): DraftLine => ({
  key: key ?? `line-${Date.now()}-${++lineSeq}`,
  order_id: "",
  proyek_filter: "",
  order_item_id: "",
  ra: "",
  ri: "",
  keterangan: "",
});

let spprbItemSeq = 1;
const emptySpprbItem = (key?: string): QuickSpprbItem => ({
  key: key ?? `si-${++spprbItemSeq}`,
  kode_sumber_daya: "",
  type_produk: "",
  qty_spprb: "",
});

const defaultDraft = (): DraftState => ({
  tanggal: "2026-11-24",
  jalurBase: "VIII",
  shift: "P",
  namaKkr: "KKR Jalur VIII",
  lines: [emptyLine("line-0")],
});

function statusBadge(s: StatusApproval) {
  if (s === "DISETUJUI") return <Badge tone="green"><CheckCircle2 className="size-3" /> DISETUJUI</Badge>;
  if (s === "DIPERIKSA") return <Badge tone="blue"><ClipboardCheck className="size-3" /> DIPERIKSA</Badge>;
  return <Badge tone="amber">DRAFT (KKR)</Badge>;
}

export default function ProduksiPage() {
  const { snap, computed, dispatch, toast } = useData();
  const [draft, setDraft] = React.useState<DraftState>(defaultDraft);
  const [draftSavedAt, setDraftSavedAt] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [filterDate, setFilterDate] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState<"" | StatusApproval>("");
  const [showAdprod, setShowAdprod] = React.useState(false);
  const [printGroup, setPrintGroup] = React.useState<P2PrintGroup | null>(null);
  const hydrated = React.useRef(false);

  // Collapsible Panel: Input SPPrB Baru
  const [spprbOpen, setSpprbOpen] = React.useState(false);
  const [newNoSpprb, setNewNoSpprb] = React.useState("");
  const [newNoNpp, setNewNoNpp] = React.useState("");
  const [newPelanggan, setNewPelanggan] = React.useState("");
  const [newProyek, setNewProyek] = React.useState("");
  const [newWilayah, setNewWilayah] = React.useState(WILAYAH_OPTIONS[0]);
  const [newKodeKlas, setNewKodeKlas] = React.useState<KodeKlasifikasi>("RT");
  const [newKategori, setNewKategori] = React.useState<KategoriSheet>("PRACETAK");
  const [newSpprbItems, setNewSpprbItems] = React.useState<QuickSpprbItem[]>([emptySpprbItem("si-0")]);
  const [savingSpprb, setSavingSpprb] = React.useState(false);

  // Historical Edit Modal state
  const [editingLog, setEditingLog] = React.useState<ProductionLog | null>(null);
  const [editTanggal, setEditTanggal] = React.useState("");
  const [editJalurBase, setEditJalurBase] = React.useState("VIII");
  const [editShift, setEditShift] = React.useState<Shift>("P");
  const [editRa, setEditRa] = React.useState("");
  const [editRi, setEditRi] = React.useState("");
  const [editKet, setEditKet] = React.useState("");
  const [editKkr, setEditKkr] = React.useState("");
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Auto-classifier from No. SPPrB (Klasifikasi dan Penjelasan Produk)
  const detectedKode = React.useMemo(() => parseKodeFromSpprb(newNoSpprb), [newNoSpprb]);
  React.useEffect(() => {
    if (!detectedKode) return;
    setNewKodeKlas(detectedKode);
    const info = KLASIFIKASI[detectedKode];
    if (info.sheetDefault) {
      setNewKategori(info.sheetDefault);
    } else if (detectedKode === "PI" && newKategori !== "TP_BULAT" && newKategori !== "TP_KOTAK") {
      setNewKategori("TP_BULAT");
    }
  }, [detectedKode, newKategori]);

  // Restore draft from localStorage
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftState;
        if (parsed?.tanggal && Array.isArray(parsed.lines) && parsed.lines.length > 0) setDraft(parsed);
      }
    } catch { /* ignore */ }
    hydrated.current = true;
  }, []);

  React.useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      setDraftSavedAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch { /* ignore */ }
  }, [draft]);

  const orders = React.useMemo(() => snap?.orders ?? [], [snap]);
  const orderItems = React.useMemo(() => snap?.order_items ?? [], [snap]);
  const orderMap = React.useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const itemMap = React.useMemo(() => new Map(orderItems.map((i) => [i.id, i])), [orderItems]);
  const monMap = React.useMemo(() => new Map((computed?.rows ?? []).map((r) => [r.item.id, r])), [computed]);

  const itemsByOrder = React.useMemo(() => {
    const m = new Map<string, typeof orderItems>();
    for (const it of orderItems) {
      const arr = m.get(it.order_id) ?? [];
      arr.push(it);
      m.set(it.order_id, arr);
    }
    return m;
  }, [orderItems]);

  // Distinct Proyek options
  const proyekOptions: ComboOption[] = React.useMemo(() => {
    const seen = new Map<string, { proyek: string; pelanggan: string; count: number }>();
    for (const o of orders) {
      const key = (o.proyek || o.pelanggan || "").trim();
      if (!key) continue;
      const cur = seen.get(key) ?? { proyek: key, pelanggan: o.pelanggan, count: 0 };
      cur.count++;
      seen.set(key, cur);
    }
    return Array.from(seen.values()).map((p) => ({
      value: p.proyek,
      label: p.proyek,
      sub: `${p.pelanggan} • ${p.count} SPPrB`,
      search: `${p.proyek} ${p.pelanggan}`,
    }));
  }, [orders]);

  // Helper to get SPPrB options (optionally filtered by proyek)
  const getSpprbOptions = React.useCallback(
    (proyekFilter: string): ComboOption[] => {
      const list = proyekFilter
        ? orders.filter((o) => (o.proyek || o.pelanggan || "").trim() === proyekFilter)
        : orders;
      return list.map((o) => ({
        value: o.id,
        label: o.no_spprb || o.no_npp,
        sub: `${o.no_npp} • ${o.pelanggan} • ${o.proyek || "-"}`,
        search: `${o.no_spprb} ${o.no_npp} ${o.pelanggan} ${o.proyek} ${o.kode_klasifikasi}`,
        right: <Badge tone="blue">{o.kode_klasifikasi}</Badge>,
      }));
    },
    [orders],
  );

  // Helper to get Type Produk options filtered by SPPrB or Proyek
  const getProductOptions = React.useCallback(
    (orderId: string, proyekFilter: string): ComboOption[] => {
      let filteredItems = orderItems;
      if (orderId) {
        filteredItems = itemsByOrder.get(orderId) ?? [];
      } else if (proyekFilter) {
        const matchedOrderIds = new Set(
          orders.filter((o) => (o.proyek || o.pelanggan || "").trim() === proyekFilter).map((o) => o.id),
        );
        filteredItems = orderItems.filter((it) => matchedOrderIds.has(it.order_id));
      }
      return filteredItems.map((it) => {
        const o = orderMap.get(it.order_id);
        const m = monMap.get(it.id);
        const sisa = m ? Math.max(0, it.qty_spprb - m.prodIni) : it.qty_spprb;
        return {
          value: it.id,
          label: it.type_produk,
          sub: `${it.kode_sumber_daya} • ${o?.no_spprb || o?.no_npp || ""}`,
          search: `${it.type_produk} ${it.kode_sumber_daya} ${o?.no_spprb ?? ""} ${o?.pelanggan ?? ""} ${o?.proyek ?? ""}`,
          right: (
            <Badge tone={sisa === 0 ? "green" : "amber"} className="num shrink-0">
              {sisa === 0 ? "Selesai" : `Sisa ${fmtNum(sisa)}`}
            </Badge>
          ),
        };
      });
    },
    [orderItems, itemsByOrder, orders, orderMap, monMap],
  );

  const jalurOptions = React.useMemo(() => JALUR_LIST.map((j) => ({ value: j, label: `Jalur ${j}` })), []);
  const shiftOptions = React.useMemo(
    () => (["P", "S", "M"] as Shift[]).map((s) => ({ value: s, label: SHIFT_LABEL[s] })),
    [],
  );

  const updateLine = (key: string, patch: Partial<DraftLine>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const handleSelectSpprb = (lineKey: string, oid: string) => {
    if (!oid) {
      updateLine(lineKey, { order_id: "", order_item_id: "" });
      return;
    }
    const ord = orderMap.get(oid);
    const its = itemsByOrder.get(oid) ?? [];
    updateLine(lineKey, {
      order_id: oid,
      proyek_filter: ord ? (ord.proyek || ord.pelanggan || "").trim() : "",
      order_item_id: its.length === 1 ? its[0].id : "",
    });
  };

  const handleSelectProyek = (lineKey: string, proyekVal: string) => {
    if (!proyekVal) {
      updateLine(lineKey, { proyek_filter: "", order_id: "", order_item_id: "" });
      return;
    }
    const matched = orders.filter((o) => (o.proyek || o.pelanggan || "").trim() === proyekVal);
    if (matched.length === 1) {
      const ord = matched[0];
      const its = itemsByOrder.get(ord.id) ?? [];
      updateLine(lineKey, {
        proyek_filter: proyekVal,
        order_id: ord.id,
        order_item_id: its.length === 1 ? its[0].id : "",
      });
    } else {
      updateLine(lineKey, { proyek_filter: proyekVal, order_id: "", order_item_id: "" });
    }
  };

  const handleSelectProduct = (lineKey: string, itemId: string) => {
    const it = itemMap.get(itemId);
    const ord = it ? orderMap.get(it.order_id) : undefined;
    updateLine(lineKey, {
      order_item_id: itemId,
      order_id: ord?.id ?? "",
      proyek_filter: ord ? (ord.proyek || ord.pelanggan || "").trim() : "",
    });
  };

  const insertLineAfter = (idx: number) => {
    setDraft((d) => {
      const next = [...d.lines];
      next.splice(idx + 1, 0, emptyLine());
      return { ...d, lines: next };
    });
  };

  const removeLine = (key: string) =>
    setDraft((d) => ({ ...d, lines: d.lines.length > 1 ? d.lines.filter((l) => l.key !== key) : d.lines }));

  const resetForm = () => {
    setDraft(defaultDraft());
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    toast("Draft Produksi P2 & BA dikosongkan", "info");
  };

  async function handleSaveQuickSpprb(e: React.FormEvent) {
    e.preventDefault();
    const validItems = newSpprbItems.filter((i) => i.type_produk.trim() && (Number(i.qty_spprb) || 0) > 0);
    if (!newNoSpprb.trim() || !newNoNpp.trim() || !newPelanggan.trim() || !validItems.length) {
      toast("Lengkapi No. SPPrB, No. NPP, Pelanggan, dan minimal 1 Type Produk dengan Qty > 0.", "err");
      return;
    }
    setSavingSpprb(true);
    const ok = await dispatch(
      {
        op: "createOrder",
        order: {
          no_npp: newNoNpp.trim(),
          no_spprb: newNoSpprb.trim(),
          pelanggan: newPelanggan.trim(),
          proyek: newProyek.trim() || newPelanggan.trim(),
          wilayah_penjualan: newWilayah,
          kode_klasifikasi: newKodeKlas,
          kategori_sheet: newKategori,
          tanggal_penerimaan_spprb: draft.tanggal || "2026-11-24",
          jalur_default: `JL ${draft.jalurBase}`,
        },
        items: validItems.map((i) => ({
          kode_sumber_daya: i.kode_sumber_daya.trim() || "-",
          type_produk: i.type_produk.trim(),
          qty_spprb: Math.round(Number(i.qty_spprb) || 0),
          prod_sd_minggu_lalu: 0,
          dist_sd_minggu_lalu: 0,
          volume_m3_per_unit: null,
          harga_satuan: null,
        })),
      },
      `SPPrB ${newNoSpprb.trim()} (${KATEGORI_LABEL[newKategori]}) tersimpan & langsung siap dipilih di Form P2!`,
    );
    setSavingSpprb(false);
    if (ok) {
      setNewNoSpprb("");
      setNewNoNpp("");
      setNewPelanggan("");
      setNewProyek("");
      setNewSpprbItems([emptySpprbItem()]);
      setSpprbOpen(false);
    }
  }

  const totalRa = draft.lines.reduce((a, l) => a + (Number(l.ra) || 0), 0);
  const totalRi = draft.lines.reduce((a, l) => a + (Number(l.ri) || 0), 0);
  const totalDiff = totalRi - totalRa;
  const wInfo = weekOf(draft.tanggal || "2026-11-24");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const valid = draft.lines.filter((l) => l.order_item_id && (Number(l.ra) > 0 || Number(l.ri) > 0));
    if (valid.length === 0) {
      toast("Pilih minimal 1 Type Produk dengan nilai Ra atau Ri > 0.", "err");
      return;
    }
    setSubmitting(true);
    const jalur = `${draft.jalurBase}/${draft.shift}`;
    const ok = await dispatch(
      {
        op: "addProductionLogs",
        logs: valid.map((l) => ({
          tanggal: draft.tanggal,
          minggu_ke: wInfo.minggu,
          tahun: wInfo.tahun,
          jalur,
          shift: draft.shift,
          order_item_id: l.order_item_id,
          ra_rencana: Math.max(0, Number(l.ra) || 0),
          ri_realisasi: Math.max(0, Number(l.ri) || 0),
          tenaga_kerja_p: null,
          tenaga_kerja_s: null,
          tenaga_kerja_m: null,
          keterangan: l.keterangan.trim() || null,
          status_approval: "DRAFT",
          nama_kkr: draft.namaKkr.trim() || `KKR Jalur ${draft.jalurBase}`,
          nama_pemeriksa: null,
          nama_mengetahui: null,
          approved_at: null,
        })),
      },
      `Form P2 & BA (${valid.length} item, Jalur ${jalur}) tersimpan & langsung memperbarui Monitoring.`,
    );
    setSubmitting(false);
    if (ok) {
      setDraft((d) => ({ ...d, lines: [emptyLine()] }));
    }
  }

  const groups = React.useMemo(() => {
    const logs = (snap?.production_logs ?? []).filter((l) => {
      if (!showAdprod && l.jalur === "ADPROD") return false;
      if (filterDate && l.tanggal !== filterDate) return false;
      if (filterStatus && l.status_approval !== filterStatus) return false;
      return true;
    });
    const m = new Map<string, { tanggal: string; jalur: string; logs: ProductionLog[] }>();
    for (const l of logs) {
      const k = `${l.tanggal}|${l.jalur}`;
      const cur = m.get(k) ?? { tanggal: l.tanggal, jalur: l.jalur, logs: [] };
      cur.logs.push(l);
      m.set(k, cur);
    }
    return Array.from(m.values()).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.jalur.localeCompare(b.jalur));
  }, [snap, showAdprod, filterDate, filterStatus]);

  function openPrintForDate(tanggal: string) {
    const dayLogs = (snap?.production_logs ?? []).filter((l) => l.tanggal === tanggal && l.jalur !== "ADPROD");
    if (!dayLogs.length) {
      toast(`Belum ada log produksi P-2 pada tanggal ${fmtDate(tanggal)} untuk dicetak.`, "info");
      return;
    }
    setPrintGroup({ tanggal, logs: dayLogs, orders: orderMap, items: itemMap });
  }

  async function advanceStatus(tanggal: string, jalur: string, next: StatusApproval) {
    const nama = next === "DIPERIKSA" ? "INDRA H" : next === "DISETUJUI" ? "SATRIA A.P ST" : undefined;
    const msg =
      next === "DIPERIKSA"
        ? `Jalur ${jalur} (${fmtDate(tanggal)}) diverifikasi oleh Ass. Kasi Prod.`
        : `Jalur ${jalur} (${fmtDate(tanggal)}) disetujui oleh Kasi Produksi.`;
    await dispatch({ op: "setProductionStatus", tanggal, jalur, status: next, nama }, msg);
  }

  function openEditModal(l: ProductionLog) {
    const [base] = l.jalur.split("/");
    setEditingLog(l);
    setEditTanggal(l.tanggal);
    setEditJalurBase(JALUR_LIST.includes(base) ? base : "VIII");
    setEditShift(l.shift);
    setEditRa(String(l.ra_rencana));
    setEditRi(String(l.ri_realisasi));
    setEditKet(l.keterangan ?? "");
    setEditKkr(l.nama_kkr ?? "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    setSavingEdit(true);
    const nextJalur = editingLog.jalur === "ADPROD" ? "ADPROD" : `${editJalurBase}/${editShift}`;
    const ok = await dispatch(
      {
        op: "updateProductionLog",
        id: editingLog.id,
        patch: {
          tanggal: editTanggal,
          jalur: nextJalur,
          shift: editShift,
          ra_rencana: Math.max(0, Number(editRa) || 0),
          ri_realisasi: Math.max(0, Number(editRi) || 0),
          keterangan: editKet.trim() || null,
          nama_kkr: editKkr.trim() || editingLog.nama_kkr,
        },
      },
      "Riwayat produksi berhasil diperbarui & Monitoring terkalkulasi ulang.",
    );
    setSavingEdit(false);
    if (ok) setEditingLog(null);
  }

  const spprbKlasInfo = KLASIFIKASI[newKodeKlas];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Produksi P2 dan BA"
        subtitle="Input SPPrB baru, pencatatan rencana vs realisasi produksi harian horizontal, dan verifikasi 3 tingkat."
        actions={
          draftSavedAt ? (
            <span className="num inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted">
              <Save className="size-3.5 text-ok" /> Draft tersimpan {draftSavedAt}
            </span>
          ) : null
        }
      />

      {/* PANEL 1: INPUT SPPrB BARU (Collapsible Quick-Form di Paling Atas) */}
      <Card className="border-wika/30">
        <button
          type="button"
          onClick={() => setSpprbOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-wika-soft/40"
        >
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-md bg-wika-soft text-wika">
              <ClipboardList className="size-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-navy">Input SPPrB Baru</span>
                <Badge tone="blue" className="text-[10px]"><Sparkles className="size-3" /> Auto-Klasifikasi Produk</Badge>
              </div>
              <p className="text-xs text-muted">
                Tambahkan SPPrB &amp; produk baru langsung di sini — otomatis tersedia pada form Produksi P2 &amp; BA di bawah tanpa refresh.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-navy">
            {spprbOpen ? "Tutup Form" : "+ Input SPPrB Baru"}
            {spprbOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {spprbOpen ? (
          <CardBody className="border-t border-line bg-slate-50/50">
            <form onSubmit={handleSaveQuickSpprb} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="No. SPPrB *" hint="Auto-deteksi PO/PI/RT/HD/BR/RY/MR/OT">
                  <Input value={newNoSpprb} onChange={(e) => setNewNoSpprb(e.target.value)} placeholder="160/RT/SPPRB/VI/WP-V/2026/P04" className="num" required />
                </Field>
                <Field label="No. NPP *">
                  <Input value={newNoNpp} onChange={(e) => setNewNoNpp(e.target.value)} placeholder="26.1E.1480.BF" className="num" required />
                </Field>
                <Field label="Pelanggan *">
                  <Input value={newPelanggan} onChange={(e) => setNewPelanggan(e.target.value)} placeholder="Nama Pelanggan / JO" required />
                </Field>
                <Field label="Proyek *">
                  <Input value={newProyek} onChange={(e) => setNewProyek(e.target.value)} placeholder="Nama Proyek" required />
                </Field>
              </div>

              <div className="grid gap-3 rounded-lg border border-wika/25 bg-wika-soft/50 p-3 sm:grid-cols-3">
                <Field label="Kode Klasifikasi">
                  <Select
                    value={newKodeKlas}
                    onChange={(e) => {
                      const k = e.target.value as KodeKlasifikasi;
                      setNewKodeKlas(k);
                      if (KLASIFIKASI[k].sheetDefault) setNewKategori(KLASIFIKASI[k].sheetDefault!);
                      else if (newKategori !== "TP_BULAT" && newKategori !== "TP_KOTAK") setNewKategori("TP_BULAT");
                    }}
                  >
                    {(Object.keys(KLASIFIKASI) as KodeKlasifikasi[]).map((k) => (
                      <option key={k} value={k}>{k} — {KLASIFIKASI[k].nama}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Kategori Sheet Monitoring" hint={detectedKode ? `Terdeteksi otomatis dari SPPrB (${detectedKode})` : "Pilih kategori produk"}>
                  <Select value={newKategori} onChange={(e) => setNewKategori(e.target.value as KategoriSheet)} disabled={spprbKlasInfo.sheetOptions.length === 1}>
                    {spprbKlasInfo.sheetOptions.map((s) => <option key={s} value={s}>{KATEGORI_LABEL[s]}</option>)}
                  </Select>
                </Field>
                <Field label="Wilayah Penjualan">
                  <Select value={newWilayah} onChange={(e) => setNewWilayah(e.target.value)}>
                    {WILAYAH_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                  </Select>
                </Field>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-navy">Daftar Item Produk SPPrB</span>
                  <Button type="button" variant="soft" size="sm" onClick={() => setNewSpprbItems((p) => [...p, emptySpprbItem()])}>
                    <Plus className="size-3.5" /> Tambah Item Produk
                  </Button>
                </div>
                {newSpprbItems.map((it, idx) => (
                  <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-md border border-line bg-surface p-2.5">
                    <Field label={`Kode Sumber Daya #${idx + 1}`} className="col-span-4 sm:col-span-3">
                      <Input
                        value={it.kode_sumber_daya}
                        onChange={(e) => setNewSpprbItems((p) => p.map((x) => (x.key === it.key ? { ...x, kode_sumber_daya: e.target.value } : x)))}
                        placeholder="BAA112PF15"
                        className="num min-h-9"
                      />
                    </Field>
                    <Field label="Type Produk *" className="col-span-8 sm:col-span-5">
                      <Input
                        value={it.type_produk}
                        onChange={(e) => setNewSpprbItems((p) => p.map((x) => (x.key === it.key ? { ...x, type_produk: e.target.value } : x)))}
                        placeholder="W.500.A.1000.L-18"
                        className="num min-h-9"
                        required
                      />
                    </Field>
                    <Field label="Qty SPPrB *" className="col-span-10 sm:col-span-3">
                      <NumInput
                        value={it.qty_spprb}
                        onChange={(e) => setNewSpprbItems((p) => p.map((x) => (x.key === it.key ? { ...x, qty_spprb: e.target.value } : x)))}
                        placeholder="100"
                        className="min-h-9"
                        required
                      />
                    </Field>
                    <div className="col-span-2 flex justify-end sm:col-span-1">
                      {newSpprbItems.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setNewSpprbItems((p) => p.filter((x) => x.key !== it.key))}
                          className="rounded p-2 text-muted hover:bg-alert-soft hover:text-alert"
                          aria-label="Hapus item"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-3">
                <Button type="button" variant="outline" onClick={() => setSpprbOpen(false)}>Batal</Button>
                <Button type="submit" disabled={savingSpprb}>
                  <CheckCheck className="size-4" /> {savingSpprb ? "Menyimpan…" : "Simpan SPPrB Baru"}
                </Button>
              </div>
            </form>
          </CardBody>
        ) : null}
      </Card>

      {/* PANEL 2: FORM INPUT PRODUKSI P2 & BA — WIDE HORIZONTAL GRID */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Factory className="size-4 text-wika" /> Form Input Produksi P2 &amp; BA (Layout Horizontal)
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted">
              Arahkan kursor pada dropdown SPPrB, Proyek, Type Produk, Jalur, atau Shift untuk membuka daftar otomatis.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={resetForm} type="button">
            <RotateCcw className="size-3.5" /> Reset Draft
          </Button>
        </CardHeader>

        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Top Bar: Tanggal, Jalur (Hover), Shift (Hover) */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-line bg-slate-50/70 p-3 sm:grid-cols-3">
              <Field
                label="Tanggal Produksi"
                hint={<span className="num font-semibold text-wika-dark">{dayName(draft.tanggal)} • Minggu {wInfo.minggu}/{wInfo.tahun}</span>}
              >
                <Input type="date" value={draft.tanggal} onChange={(e) => setDraft({ ...draft, tanggal: e.target.value })} required />
              </Field>
              <Field label="Jalur Produksi">
                <HoverDropdown
                  options={jalurOptions}
                  value={draft.jalurBase}
                  onChange={(v) => setDraft({ ...draft, jalurBase: v, namaKkr: `KKR Jalur ${v}` })}
                />
              </Field>
              <Field label="Shift">
                <HoverDropdown
                  options={shiftOptions}
                  value={draft.shift}
                  onChange={(v) => setDraft({ ...draft, shift: v as Shift })}
                />
              </Field>
            </div>

            {/* Wide Horizontal Entry Grid */}
            <div className="overflow-x-auto rounded-lg border border-line pb-2">
              <table className="w-full min-w-[1160px] border-collapse text-xs">
                <thead>
                  <tr className="bg-navy text-white">
                    <th className="w-10 border-r border-white/15 px-2 py-2.5 text-center font-bold">No</th>
                    <th className="min-w-[205px] border-r border-white/15 px-2.5 py-2.5 text-left font-bold">No. SPPrB</th>
                    <th className="min-w-[205px] border-r border-white/15 px-2.5 py-2.5 text-left font-bold">Proyek</th>
                    <th className="min-w-[205px] border-r border-white/15 px-2.5 py-2.5 text-left font-bold">Type Produk</th>
                    <th className="w-[125px] border-r border-white/15 px-2.5 py-2.5 text-left font-bold">Kode Produk</th>
                    <th className="w-[82px] border-r border-white/15 px-2 py-2.5 text-right font-bold">Ra</th>
                    <th className="w-[82px] border-r border-white/15 px-2 py-2.5 text-right font-bold">Ri</th>
                    <th className="w-[74px] border-r border-white/15 px-2 py-2.5 text-center font-bold">+/-</th>
                    <th className="min-w-[155px] border-r border-white/15 px-2.5 py-2.5 text-left font-bold">Keterangan</th>
                    <th className="w-[82px] px-2 py-2.5 text-center font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.lines.map((line, idx) => {
                    const ra = Number(line.ra) || 0;
                    const ri = Number(line.ri) || 0;
                    const diff = ri - ra;
                    const selectedItem = line.order_item_id ? itemMap.get(line.order_item_id) : undefined;
                    const spprbOpts = getSpprbOptions(line.proyek_filter);
                    const prodOpts = getProductOptions(line.order_id, line.proyek_filter);

                    return (
                      <tr key={line.key} className="border-b border-line bg-surface align-middle last:border-b-0 hover:bg-slate-50/70">
                        <td className="num border-r border-line px-2 py-2 text-center font-bold text-muted">{idx + 1}</td>
                        <td className="border-r border-line p-1.5">
                          <HoverCombobox
                            compact
                            clearable
                            options={spprbOpts}
                            value={line.order_id}
                            onChange={(v) => handleSelectSpprb(line.key, v)}
                            placeholder="Pilih No. SPPrB…"
                            menuClassName="min-w-[22rem]"
                          />
                        </td>
                        <td className="border-r border-line p-1.5">
                          <HoverCombobox
                            compact
                            clearable
                            options={proyekOptions}
                            value={line.proyek_filter}
                            onChange={(v) => handleSelectProyek(line.key, v)}
                            placeholder="Pilih Proyek…"
                            menuClassName="min-w-[22rem]"
                          />
                        </td>
                        <td className="border-r border-line p-1.5">
                          <HoverCombobox
                            compact
                            clearable
                            options={prodOpts}
                            value={line.order_item_id}
                            onChange={(v) => handleSelectProduct(line.key, v)}
                            placeholder="Pilih Type Produk…"
                            menuClassName="min-w-[22rem]"
                          />
                        </td>
                        <td className="border-r border-line p-1.5">
                          <input
                            type="text"
                            readOnly
                            value={selectedItem?.kode_sumber_daya ?? ""}
                            placeholder="Auto"
                            className="num h-9 w-full rounded-md border border-line bg-slate-100 px-2.5 text-xs font-semibold text-navy outline-none"
                          />
                        </td>
                        <td className="border-r border-line p-1.5">
                          <NumInput
                            value={line.ra}
                            onChange={(e) => updateLine(line.key, { ra: e.target.value })}
                            placeholder="0"
                            aria-label={`Ra baris ${idx + 1}`}
                            className="min-h-9 h-9 px-2 text-xs"
                          />
                        </td>
                        <td className="border-r border-line p-1.5">
                          <NumInput
                            value={line.ri}
                            onChange={(e) => updateLine(line.key, { ri: e.target.value })}
                            placeholder="0"
                            aria-label={`Ri baris ${idx + 1}`}
                            className="min-h-9 h-9 px-2 text-xs font-bold"
                          />
                        </td>
                        <td className="border-r border-line px-2 py-2 text-center">
                          <Badge tone={diff < 0 ? "red" : "green"} className="num">
                            {fmtSigned(diff)}
                          </Badge>
                        </td>
                        <td className="border-r border-line p-1.5">
                          <Input
                            value={line.keterangan}
                            onChange={(e) => updateLine(line.key, { keterangan: e.target.value })}
                            placeholder="Catatan teknis…"
                            className="min-h-9 h-9 px-2.5 text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => insertLineAfter(idx)}
                              title="Tambah baris baru di bawah"
                              className="inline-flex size-8 items-center justify-center rounded-md bg-wika-soft text-wika-dark transition-colors hover:bg-wika hover:text-white"
                              aria-label="Tambah baris"
                            >
                              <Plus className="size-4" />
                            </button>
                            {draft.lines.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => removeLine(line.key)}
                                title="Hapus baris ini"
                                className="inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-alert-soft hover:text-alert"
                                aria-label="Hapus baris"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-navy/5 font-bold">
                    <td colSpan={5} className="border-r border-line px-3 py-2 text-right text-xs text-navy">
                      TOTAL JALUR {draft.jalurBase}/{draft.shift} ({draft.lines.length} Baris)
                    </td>
                    <td className="num border-r border-line px-2.5 py-2 text-right text-navy">{fmtNum(totalRa)}</td>
                    <td className="num border-r border-line px-2.5 py-2 text-right text-wika-dark">{fmtNum(totalRi)}</td>
                    <td className="border-r border-line px-2 py-2 text-center">
                      <Badge tone={totalDiff < 0 ? "red" : "green"} className="num">{fmtSigned(totalDiff)}</Badge>
                    </td>
                    <td colSpan={2} className="px-2.5 py-2 text-[11px] font-normal text-muted">
                      Otomatis menghitung selisih Ri − Ra
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Footer of Form: Nama KKR + Simpan / Submit + Download PDF + Download Excel */}
            <div className="flex flex-col gap-3 rounded-lg border border-line bg-slate-50/80 p-3.5 md:flex-row md:items-end md:justify-between">
              <Field label="Nama KKR" className="w-full md:max-w-xs">
                <Input value={draft.namaKkr} onChange={(e) => setDraft({ ...draft, namaKkr: e.target.value })} placeholder="Masukkan nama KKR…" required />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="md" disabled={submitting}>
                  <CheckCheck className="size-4" /> {submitting ? "Menyimpan…" : "Simpan / Submit"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => openPrintForDate(draft.tanggal)}
                >
                  <Printer className="size-4 text-navy" /> Download PDF (Form P-2)
                </Button>
                <ExportButton
                  type="produksi"
                  tanggal={filterDate || undefined}
                  label="Download Excel (.xlsx)"
                  variant="navy"
                  size="md"
                />
              </div>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* PANEL 3: RIWAYAT PRODUKSI P2 & BA + VERIFIKASI 3 TINGKAT (FULL CRUD) */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>Riwayat Produksi P2 &amp; BA &amp; Antrean Persetujuan 3 Tingkat</CardTitle>
            <p className="mt-0.5 text-xs text-muted">Alur: DRAFT (KKR) → Verifikasi (Ass. Kasi Prod) → Setujui (Kasi Produksi) • Mendukung Edit &amp; Hapus histori langsung.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" aria-label="Filter tanggal" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="min-h-9 w-auto text-xs" />
            <Select aria-label="Filter status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as "" | StatusApproval)} className="min-h-9 text-xs font-semibold">
              <option value="">Semua Status</option>
              <option value="DRAFT">DRAFT (KKR)</option>
              <option value="DIPERIKSA">DIPERIKSA</option>
              <option value="DISETUJUI">DISETUJUI</option>
            </Select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={showAdprod} onChange={(e) => setShowAdprod(e.target.checked)} className="rounded border-line" />
              Tampilkan impor ADPROD
            </label>
          </div>
        </CardHeader>
        <CardBody className="space-y-3">
          {groups.length === 0 ? (
            <EmptyState icon={<Factory className="size-8" />} title="Belum ada laporan P2 & BA yang cocok" hint="Input data baru pada formulir di atas atau ubah filter tanggal." />
          ) : (
            groups.map((g) => {
              const st = g.logs[0].status_approval;
              const gRa = g.logs.reduce((a, l) => a + l.ra_rencana, 0);
              const gRi = g.logs.reduce((a, l) => a + l.ri_realisasi, 0);
              const gDiff = gRi - gRa;
              const first = g.logs[0];
              return (
                <div key={`${g.tanggal}|${g.jalur}`} className="rounded-lg border border-line bg-surface">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-slate-50 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="navy" className="num">Jalur {g.jalur}</Badge>
                      <span className="num text-xs font-bold text-navy">{dayName(g.tanggal)}, {fmtDate(g.tanggal)}</span>
                      {statusBadge(st)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {g.jalur !== "ADPROD" ? (
                        <>
                          <Button variant="outline" size="sm" onClick={() => openPrintForDate(g.tanggal)}>
                            <Printer className="size-3.5" /> Cetak PDF P-2
                          </Button>
                          <ExportButton type="produksi" tanggal={g.tanggal} label="Excel P-2" variant="outline" size="sm" />
                        </>
                      ) : null}
                      {st === "DRAFT" ? (
                        <Button variant="primary" size="sm" onClick={() => advanceStatus(g.tanggal, g.jalur, "DIPERIKSA")}>
                          <ClipboardCheck className="size-3.5" /> Verifikasi (Ass. Kasi Prod)
                        </Button>
                      ) : null}
                      {st === "DIPERIKSA" ? (
                        <Button variant="success" size="sm" onClick={() => advanceStatus(g.tanggal, g.jalur, "DISETUJUI")}>
                          <ShieldCheck className="size-3.5" /> Setujui (Kasi Produksi)
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-line text-[11px] text-muted">
                          <th className="px-3 py-1.5 text-left font-semibold">SPPrB / Proyek / Type Produk</th>
                          <th className="px-2 py-1.5 text-left font-semibold">Kode SD</th>
                          <th className="px-2 py-1.5 text-right font-semibold">Ra</th>
                          <th className="px-2 py-1.5 text-right font-semibold">Ri</th>
                          <th className="px-2 py-1.5 text-right font-semibold">+/-</th>
                          <th className="px-2 py-1.5 text-left font-semibold">Ket.</th>
                          <th className="w-20 px-2 py-1.5 text-center font-semibold">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.logs.map((l) => {
                          const it = itemMap.get(l.order_item_id);
                          const ord = it ? orderMap.get(it.order_id) : undefined;
                          return (
                            <tr key={l.id} className="border-b border-line/60 last:border-b-0 hover:bg-hover">
                              <td className="px-3 py-2">
                                <div className="num font-semibold text-ink">{it?.type_produk ?? l.keterangan ?? "–"}</div>
                                {ord ? (
                                  <div className="text-[11px] text-muted">
                                    <span className="num font-medium text-navy">{ord.no_spprb || ord.no_npp}</span> • {ord.proyek || ord.pelanggan}
                                  </div>
                                ) : null}
                              </td>
                              <td className="num px-2 py-2 text-[11px] text-muted">{it?.kode_sumber_daya ?? "–"}</td>
                              <td className="num px-2 py-2 text-right">{fmtNum(l.ra_rencana)}</td>
                              <td className="num px-2 py-2 text-right font-bold">{fmtNum(l.ri_realisasi)}</td>
                              <td className={cn("num px-2 py-2 text-right font-bold", l.selisih < 0 ? "text-alert" : "text-ok")}>
                                {fmtSigned(l.selisih)}
                              </td>
                              <td className="px-2 py-2 text-[11px] text-muted">{l.keterangan ?? "–"}</td>
                              <td className="px-2 py-2">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(l)}
                                    className="rounded p-1.5 text-muted hover:bg-wika-soft hover:text-wika-dark"
                                    title="Edit log produksi"
                                    aria-label="Edit log produksi"
                                  >
                                    <Pencil className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirm(`Hapus log produksi ${it?.type_produk ?? ""} tanggal ${fmtDate(l.tanggal)}?`)) {
                                        dispatch({ op: "deleteProductionLogs", ids: [l.id] }, "Baris produksi dihapus & Monitoring diperbarui.");
                                      }
                                    }}
                                    className="rounded p-1.5 text-muted hover:bg-alert-soft hover:text-alert"
                                    title="Hapus log produksi"
                                    aria-label="Hapus entri"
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
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-slate-50/70 px-3.5 py-2 text-[11px] text-muted">
                    <div className="flex flex-wrap items-center gap-3">
                      <span>KKR: <b className="text-ink">{first.nama_kkr}</b></span>
                      {first.nama_pemeriksa ? <span>Diperiksa: <b className="text-wika-dark">{first.nama_pemeriksa}</b></span> : null}
                      {first.nama_mengetahui ? <span>Disetujui: <b className="text-ok">{first.nama_mengetahui}</b></span> : null}
                    </div>
                    <div className="num font-bold text-navy">
                      Total Ra {fmtNum(gRa)} · Ri {fmtNum(gRi)} · <span className={gDiff < 0 ? "text-alert" : "text-ok"}>{fmtSigned(gDiff)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </CardBody>
      </Card>

      {/* Edit Production Log Modal */}
      <Dialog
        open={Boolean(editingLog)}
        onOpenChange={(o) => !o && setEditingLog(null)}
        title="Edit Riwayat Produksi P2 & BA"
        description="Perubahan langsung memperbarui Sisa Produksi, Stock Aktif, Monitoring, dan Google Sheets."
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tanggal">
              <Input type="date" value={editTanggal} onChange={(e) => setEditTanggal(e.target.value)} required />
            </Field>
            <Field label="Jalur">
              <Select value={editJalurBase} onChange={(e) => setEditJalurBase(e.target.value)} disabled={editingLog?.jalur === "ADPROD"}>
                {JALUR_LIST.map((j) => <option key={j} value={j}>Jalur {j}</option>)}
              </Select>
            </Field>
            <Field label="Shift">
              <Select value={editShift} onChange={(e) => setEditShift(e.target.value as Shift)}>
                {(["P", "S", "M"] as Shift[]).map((s) => <option key={s} value={s}>{SHIFT_LABEL[s]}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Rencana (Ra)">
              <NumInput value={editRa} onChange={(e) => setEditRa(e.target.value)} required />
            </Field>
            <Field label="Realisasi (Ri)">
              <NumInput value={editRi} onChange={(e) => setEditRi(e.target.value)} required />
            </Field>
          </div>
          <Field label="Nama KKR">
            <Input value={editKkr} onChange={(e) => setEditKkr(e.target.value)} />
          </Field>
          <Field label="Keterangan">
            <Input value={editKet} onChange={(e) => setEditKet(e.target.value)} placeholder="Catatan teknis…" />
          </Field>
          <div className="flex justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" onClick={() => setEditingLog(null)}>Batal</Button>
            <Button type="submit" disabled={savingEdit}><Save className="size-4" /> {savingEdit ? "Menyimpan…" : "Simpan Perubahan"}</Button>
          </div>
        </form>
      </Dialog>

      {/* Print Form P-2 Dialog */}
      <Dialog
        open={Boolean(printGroup)}
        onOpenChange={(o) => !o && setPrintGroup(null)}
        title={printGroup ? `Pratinjau Cetak Form P-2 — ${fmtDate(printGroup.tanggal)}` : ""}
        description="Tata letak resmi PCP - PSR - PEP • Plant 2F Pasuruan (A4 Landscape)"
        className="max-w-5xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setPrintGroup(null)}>Tutup</Button>
            <Button variant="navy" onClick={() => window.print()}><Printer className="size-4" /> Cetak / Simpan PDF</Button>
          </>
        }
      >
        {printGroup ? <FormP2PrintSheet group={printGroup} /> : null}
      </Dialog>
    </div>
  );
}
