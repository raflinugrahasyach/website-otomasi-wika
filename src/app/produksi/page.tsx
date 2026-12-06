"use client";
import * as React from "react";
import {
  CheckCheck, CheckCircle2, ClipboardCheck, Factory, Plus, Printer, RotateCcw, Save, ShieldCheck, Trash2, Users,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton } from "@/components/controls";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Combobox, Dialog, EmptyState, Field, Input, NumInput, PageHeader, Select, type ComboOption,
} from "@/components/ui/ui";
import { FormP2PrintSheet, type P2PrintGroup } from "@/components/form-p2-print";
import { dayName, fmtDate, fmtNum, fmtSigned } from "@/lib/format";
import { weekOf } from "@/lib/wika";
import type { Order, OrderItem, ProductionLog, Shift, StatusApproval } from "@/lib/types";
import { cn } from "@/lib/cn";

const DRAFT_KEY = "wika-p2-draft-v1";
const JALUR_LIST = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const SHIFT_LABEL: Record<Shift, string> = { P: "Pagi (P)", S: "Siang (S)", M: "Malam (M)" };

interface DraftLine {
  key: string;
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
  tkP: string;
  tkS: string;
  tkM: string;
  lines: DraftLine[];
}

let lineSeq = 1;
const emptyLine = (key?: string): DraftLine => ({ key: key ?? `line-${++lineSeq}`, order_item_id: "", ra: "", ri: "", keterangan: "" });

const defaultDraft = (): DraftState => ({
  tanggal: "2026-11-24",
  jalurBase: "VIII",
  shift: "P",
  namaKkr: "KKR Jalur VIII",
  tkP: "9",
  tkS: "9",
  tkM: "9",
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
  const [printGroup, setPrintGroup] = React.useState<P2PrintGroup | null>(null);
  const hydrated = React.useRef(false);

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

  // Auto-save draft to localStorage
  React.useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      setDraftSavedAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch { /* ignore */ }
  }, [draft]);

  const orderMap = React.useMemo(() => new Map((snap?.orders ?? []).map((o) => [o.id, o])), [snap]);
  const itemMap = React.useMemo(() => new Map((snap?.order_items ?? []).map((i) => [i.id, i])), [snap]);
  const monMap = React.useMemo(() => new Map((computed?.rows ?? []).map((r) => [r.item.id, r])), [computed]);

  // Searchable combobox options showing Customer & Sisa Produksi
  const productOptions: ComboOption[] = React.useMemo(() => {
    if (!snap) return [];
    return snap.order_items
      .filter((it) => it.qty_spprb > 0)
      .map((it) => {
        const o = orderMap.get(it.order_id);
        const m = monMap.get(it.id);
        const sisa = m ? Math.max(0, it.qty_spprb - m.prodIni) : it.qty_spprb;
        return {
          value: it.id,
          label: it.type_produk,
          sub: o ? `${o.pelanggan} • ${o.no_npp} • ${o.proyek}` : it.kode_sumber_daya,
          search: `${it.type_produk} ${it.kode_sumber_daya} ${o?.pelanggan ?? ""} ${o?.no_npp ?? ""} ${o?.no_spprb ?? ""} ${o?.proyek ?? ""}`,
          right: (
            <Badge tone={sisa === 0 ? "green" : "amber"} className="num shrink-0">
              {sisa === 0 ? "Selesai" : `Sisa ${fmtNum(sisa)}`}
            </Badge>
          ),
        };
      });
  }, [snap, orderMap, monMap]);

  const updateLine = (key: string, patch: Partial<DraftLine>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const addLine = () => setDraft((d) => ({ ...d, lines: [...d.lines, emptyLine()] }));
  const removeLine = (key: string) =>
    setDraft((d) => ({ ...d, lines: d.lines.length > 1 ? d.lines.filter((l) => l.key !== key) : d.lines }));

  const resetForm = () => {
    const fresh = defaultDraft();
    setDraft(fresh);
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    toast("Draft Form P-2 dikosongkan", "info");
  };

  const totalRa = draft.lines.reduce((a, l) => a + (Number(l.ra) || 0), 0);
  const totalRi = draft.lines.reduce((a, l) => a + (Number(l.ri) || 0), 0);
  const totalDiff = totalRi - totalRa;
  const wInfo = weekOf(draft.tanggal || "2026-11-24");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const valid = draft.lines.filter((l) => l.order_item_id && (Number(l.ra) > 0 || Number(l.ri) > 0));
    if (valid.length === 0) {
      toast("Pilih minimal 1 Type Produksi dengan nilai Ra atau Ri > 0.", "err");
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
          tenaga_kerja_p: draft.tkP !== "" ? Number(draft.tkP) : null,
          tenaga_kerja_s: draft.tkS !== "" ? Number(draft.tkS) : null,
          tenaga_kerja_m: draft.tkM !== "" ? Number(draft.tkM) : null,
          keterangan: l.keterangan.trim() || null,
          status_approval: "DRAFT",
          nama_kkr: draft.namaKkr.trim() || `KKR Jalur ${draft.jalurBase}`,
          nama_pemeriksa: null,
          nama_mengetahui: null,
          approved_at: null,
        })),
      },
      `Form P-2 (${valid.length} item, Jalur ${jalur}) tersimpan sebagai DRAFT & langsung memperbarui Monitoring.`,
    );
    setSubmitting(false);
    if (ok) {
      setDraft((d) => ({ ...d, lines: [emptyLine()] }));
    }
  }

  // Group P-2 logs by Date & Jalur (exclude generic ADPROD import rollups unless user wants all)
  const [showAdprod, setShowAdprod] = React.useState(false);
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

  return (
    <div className="space-y-4">
      <PageHeader
        title="Input Produksi Harian — Form P-2 Digital"
        subtitle="Menggantikan Form P-2 kertas manual. Data langsung memperbarui Master Monitoring & antrean verifikasi 3 tingkat."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {draftSavedAt ? (
              <span className="num inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted">
                <Save className="size-3.5 text-ok" /> Draft tersimpan {draftSavedAt}
              </span>
            ) : null}
            <ExportButton
              type="produksi"
              tanggal={filterDate || undefined}
              label="Download Rekap P-2 (.xlsx)"
              variant="navy"
            />
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-12">
        {/* Mobile-First Ergonomic Entry Form */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Factory className="size-4 text-wika" /> Entri Baru Form P-2</CardTitle>
            <Button variant="ghost" size="sm" onClick={resetForm} type="button">
              <RotateCcw className="size-3.5" /> Reset
            </Button>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label="Tanggal Produksi"
                  hint={<span className="num font-semibold text-wika-dark">{dayName(draft.tanggal)} • Minggu {wInfo.minggu}/{wInfo.tahun}</span>}
                >
                  <Input type="date" value={draft.tanggal} onChange={(e) => setDraft({ ...draft, tanggal: e.target.value })} required />
                </Field>
                <Field label="Nama KKR (Input)">
                  <Input value={draft.namaKkr} onChange={(e) => setDraft({ ...draft, namaKkr: e.target.value })} placeholder="Nama KKR" />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Jalur Produksi">
                  <Select value={draft.jalurBase} onChange={(e) => setDraft({ ...draft, jalurBase: e.target.value, namaKkr: `KKR Jalur ${e.target.value}` })}>
                    {JALUR_LIST.map((j) => <option key={j} value={j}>Jalur {j}</option>)}
                  </Select>
                </Field>
                <Field label="Shift">
                  <Select value={draft.shift} onChange={(e) => setDraft({ ...draft, shift: e.target.value as Shift })}>
                    {(["P", "S", "M"] as Shift[]).map((s) => <option key={s} value={s}>{SHIFT_LABEL[s]}</option>)}
                  </Select>
                </Field>
              </div>

              {/* Tenaga Kerja P / S / M */}
              <div className="rounded-md border border-line bg-slate-50 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-navy">
                  <Users className="size-3.5 text-wika" /> Jumlah Tenaga Kerja — Jalur {draft.jalurBase}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Pagi (P)"><NumInput value={draft.tkP} onChange={(e) => setDraft({ ...draft, tkP: e.target.value })} placeholder="0" /></Field>
                  <Field label="Siang (S)"><NumInput value={draft.tkS} onChange={(e) => setDraft({ ...draft, tkS: e.target.value })} placeholder="0" /></Field>
                  <Field label="Malam (M)"><NumInput value={draft.tkM} onChange={(e) => setDraft({ ...draft, tkM: e.target.value })} placeholder="0" /></Field>
                </div>
              </div>

              {/* Dynamic Multi-Row Product Entry */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-navy">Daftar Type Produksi</span>
                  <Button type="button" variant="soft" size="sm" onClick={addLine}><Plus className="size-3.5" /> Tambah Baris</Button>
                </div>

                {draft.lines.map((line, idx) => {
                  const ra = Number(line.ra) || 0;
                  const ri = Number(line.ri) || 0;
                  const diff = ri - ra;
                  return (
                    <div key={line.key} className="space-y-2.5 rounded-md border border-line bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="num text-[11px] font-bold text-muted">BARIS #{idx + 1}</span>
                        <div className="flex items-center gap-2">
                          <Badge tone={diff < 0 ? "red" : "green"} className="num">
                            Deviasi: {fmtSigned(diff)}
                          </Badge>
                          {draft.lines.length > 1 ? (
                            <button type="button" onClick={() => removeLine(line.key)} className="rounded p-1 text-muted hover:bg-alert-soft hover:text-alert" aria-label="Hapus baris">
                              <Trash2 className="size-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <Field label="Type Produksi (menampilkan Pelanggan & Sisa Produksi)">
                        <Combobox
                          options={productOptions}
                          value={line.order_item_id}
                          onChange={(v) => updateLine(line.key, { order_item_id: v })}
                          placeholder="Cari Type Produk, Pelanggan, atau NPP…"
                        />
                      </Field>
                      <div className="grid grid-cols-2 gap-2.5">
                        <Field label="Ra (Rencana)">
                          <NumInput value={line.ra} onChange={(e) => updateLine(line.key, { ra: e.target.value })} placeholder="0" />
                        </Field>
                        <Field label="Ri (Realisasi)">
                          <NumInput value={line.ri} onChange={(e) => updateLine(line.key, { ri: e.target.value })} placeholder="0" />
                        </Field>
                      </div>
                      <Field label="Keterangan (opsional)">
                        <Input value={line.keterangan} onChange={(e) => updateLine(line.key, { keterangan: e.target.value })} placeholder="Catatan teknis / kendala…" />
                      </Field>
                    </div>
                  );
                })}
              </div>

              {/* Live Totals Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-navy/15 bg-navy px-3.5 py-2.5 text-white">
                <div className="text-xs font-semibold">Total Jalur {draft.jalurBase}/{draft.shift}</div>
                <div className="num flex items-center gap-4 text-xs">
                  <span>Ra: <b>{fmtNum(totalRa)}</b></span>
                  <span>Ri: <b>{fmtNum(totalRi)}</b></span>
                  <span className={cn("rounded px-1.5 py-0.5 font-bold", totalDiff < 0 ? "bg-alert text-white" : "bg-ok text-white")}>
                    +/- {fmtSigned(totalDiff)}
                  </span>
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                <CheckCheck className="size-4" /> {submitting ? "Menyimpan…" : "Simpan Laporan Form P-2"}
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* 3-Tier Digital Approval & Verification Queue */}
        <div className="space-y-3 xl:col-span-7">
          <Card>
            <CardHeader className="flex-wrap">
              <div>
                <CardTitle>Laporan P-2 Harian & Antrean Persetujuan 3 Tingkat</CardTitle>
                <p className="mt-0.5 text-xs text-muted">Alur: DRAFT (KKR) → Verifikasi (Ass. Kasi Prod) → Setujui (Kasi Produksi)</p>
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
                <EmptyState icon={<Factory className="size-8" />} title="Belum ada laporan P-2 yang cocok" hint="Input data baru di formulir sebelah kiri atau ubah filter." />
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
                                <Printer className="size-3.5" /> Cetak Form P-2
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
                              <th className="px-3 py-1.5 text-left font-semibold">Type Produk / Pelanggan</th>
                              <th className="px-2 py-1.5 text-right font-semibold">Ra</th>
                              <th className="px-2 py-1.5 text-right font-semibold">Ri</th>
                              <th className="px-2 py-1.5 text-right font-semibold">+/-</th>
                              <th className="px-2 py-1.5 text-left font-semibold">Ket.</th>
                              <th className="w-8 px-2 py-1.5" />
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
                                    {ord ? <div className="text-[11px] text-muted">{ord.pelanggan} • <span className="num">{ord.no_npp}</span></div> : null}
                                  </td>
                                  <td className="num px-2 py-2 text-right">{fmtNum(l.ra_rencana)}</td>
                                  <td className="num px-2 py-2 text-right font-bold">{fmtNum(l.ri_realisasi)}</td>
                                  <td className={cn("num px-2 py-2 text-right font-bold", l.selisih < 0 ? "text-alert" : "text-ok")}>
                                    {fmtSigned(l.selisih)}
                                  </td>
                                  <td className="px-2 py-2 text-[11px] text-muted">{l.keterangan ?? "–"}</td>
                                  <td className="px-2 py-2 text-right">
                                    {st === "DRAFT" ? (
                                      <button
                                        type="button"
                                        onClick={() => dispatch({ op: "deleteProductionLogs", ids: [l.id] }, "Baris P-2 dihapus")}
                                        className="rounded p-1 text-muted hover:bg-alert-soft hover:text-alert"
                                        aria-label="Hapus entri"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    ) : null}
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
                          {first.tenaga_kerja_p !== null || first.tenaga_kerja_m !== null ? (
                            <span className="num">TK (P/S/M): {first.tenaga_kerja_p ?? "-"}/{first.tenaga_kerja_s ?? "-"}/{first.tenaga_kerja_m ?? "-"}</span>
                          ) : null}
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
        </div>
      </div>

      {/* Print Form P-2 Dialog */}
      <Dialog
        open={Boolean(printGroup)}
        onOpenChange={(o) => !o && setPrintGroup(null)}
        title={printGroup ? `Pratinjau Cetak Form P-2 — ${fmtDate(printGroup.tanggal)}` : ""}
        description="Tata letak resmi PT. Wijaya Karya Beton Tbk — PPB Pasuruan (A4 Landscape)"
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
