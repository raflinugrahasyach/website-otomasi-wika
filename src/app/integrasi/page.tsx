"use client";
import * as React from "react";
import {
  CheckCircle2, CloudAlert, CloudCheck, ExternalLink, FileSpreadsheet, HelpCircle, Loader2, RefreshCw, RotateCcw, Save, Upload, XCircle,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, timeLabel } from "@/components/controls";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Dialog, EmptyState, Field, Input, PageHeader, Switch,
} from "@/components/ui/ui";
import { fmtNum } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Health {
  configured: boolean;
  spreadsheet_id: string | null;
  service_account: string | null;
  health: { ok: boolean; title?: string; message: string };
}

export default function IntegrasiPage() {
  const { snap, dispatch, syncing, syncNow, refresh, toast, sheetsUrl } = useData();
  const [sheetId, setSheetId] = React.useState("");
  const [health, setHealth] = React.useState<Health | null>(null);
  const [preview, setPreview] = React.useState<{ name: string; rows: (string | number | null)[][] }[] | null>(null);
  const [previewTab, setPreviewTab] = React.useState(0);
  const [setupOpen, setSetupOpen] = React.useState(false);

  // Import Excel state
  const [dragOver, setDragOver] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [importResult, setImportResult] = React.useState<{ detected: string[]; summary: Record<string, number> } | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (snap?.settings.spreadsheet_id !== undefined) setSheetId(snap.settings.spreadsheet_id);
  }, [snap?.settings.spreadsheet_id]);

  const loadHealth = React.useCallback(async () => {
    try {
      const res = await fetch("/api/sync/google-sheets", { cache: "no-store" });
      if (res.ok) setHealth((await res.json()) as Health);
    } catch { /* ignore */ }
  }, []);

  React.useEffect(() => { loadHealth(); }, [loadHealth]);

  async function saveSheetId(e: React.FormEvent) {
    e.preventDefault();
    const ok = await dispatch({ op: "updateSettings", settings: { spreadsheet_id: sheetId.trim() } }, "Google Spreadsheet ID disimpan.");
    if (ok) loadHealth();
  }

  async function handleSyncNow() {
    const res = await syncNow();
    if (res?.preview && res.preview.length > 0) {
      setPreview(res.preview);
      setPreviewTab(0);
    }
    loadHealth();
  }

  async function uploadFiles(files: FileList | null) {
    if (!files || !files.length) return;
    setUploading(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/import/excel", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal mengimpor Excel");
      setImportResult({ detected: json.detected ?? [], summary: json.summary ?? {} });
      await refresh();
      toast("Impor Excel WIKA berhasil digabungkan ke database.", "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gagal mengimpor file", "err");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const autoSync = snap?.settings.auto_sync ?? true;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Integrasi Google Sheets & Export Center"
        subtitle="Sinkronisasi otomatis ke Google Sheets, unduh Excel (.xlsx) berformula hidup, dan impor batch workbook WIKA."
        actions={
          <Button variant="outline" onClick={() => setSetupOpen(true)}>
            <HelpCircle className="size-4" /> Panduan Koneksi Live
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Google Sheets Auto-Sync Card */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {health?.health.ok ? <CloudCheck className="size-4 text-ok" /> : <CloudAlert className="size-4 text-warn" />}
              Google Sheets Auto-Sync
            </CardTitle>
            <Badge tone={health?.health.ok ? "green" : "amber"}>
              {health?.health.ok ? `Terhubung: ${health.health.title ?? "Spreadsheet"}` : "Mode Dry-Run Preview"}
            </Badge>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-slate-50 px-3.5 py-3">
              <div>
                <div className="text-sm font-bold text-navy">Auto-Sync on Every Save</div>
                <div className="text-xs text-muted">Otomatis menyinkronkan ke Google Sheets (~2,5 detik setelah setiap input P-2, distribusi, atau SPPrB).</div>
              </div>
              <Switch
                checked={autoSync}
                label="Aktifkan Auto-Sync"
                onChange={(v) => dispatch({ op: "updateSettings", settings: { auto_sync: v } }, v ? "Auto-Sync diaktifkan." : "Auto-Sync dimatikan.")}
              />
            </div>

            <form onSubmit={saveSheetId} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field
                label="Target Google Spreadsheet ID"
                hint={health?.service_account ? `Service Account: ${health.service_account}` : "Belum ada Service Account env — klik Sync Now untuk melihat pratinjau dry-run."}
                className="flex-1"
              >
                <Input value={sheetId} onChange={(e) => setSheetId(e.target.value)} placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms" className="num" />
              </Field>
              <Button type="submit" variant="outline" className="sm:mb-5"><Save className="size-4" /> Simpan ID</Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ok/30 bg-ok-soft/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-navy">Live Google Sheets (6 Master Sheet ADPROD)</div>
                <div className="text-[11px] text-muted">
                  Hanya menyinkronkan: <b>PRACETAK</b>, <b>TP KOTAK</b>, <b>TP.BULAT</b>, <b>TL.2026</b>, <b>LAPORAN STOCK TITIPAN</b>, dan <b>PROYEK BERJALAN</b>.
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="border-ok/40 bg-surface text-ok hover:bg-ok-soft">
                <a href={sheetsUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-3.5" /> Buka Google Sheets
                </a>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <div className="text-xs text-muted">
                Status koneksi: <b className={health?.health.ok ? "text-ok" : "text-warn"}>{health?.health.message ?? "Memeriksa…"}</b>
              </div>
              <Button onClick={handleSyncNow} disabled={syncing}>
                {syncing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                {syncing ? "Menyinkronkan…" : "Sync Now"}
              </Button>
            </div>
          </CardBody>
        </Card>

        {/* Export & Import Center */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="size-4 text-wika" /> Export & Import Excel WIKA</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wide text-muted">1-Click Native Excel Export (.xlsx dengan formula)</div>
              <div className="grid gap-2">
                <ExportButton type="master" label="Download Master Monitoring (.xlsx)" variant="navy" />
                <ExportButton type="produksi" label="Download Rekap Produksi P-2 (.xlsx)" variant="primary" />
                <ExportButton type="distribusi" label="Download Rekap Distribusi & Ritase (.xlsx)" variant="outline" />
              </div>
            </div>

            <div className="border-t border-line pt-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Import Data dari Excel WIKA (.xlsx)</div>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); uploadFiles(e.dataTransfer.files); }}
                onClick={() => fileRef.current?.click()}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed px-4 py-5 text-center transition-colors",
                  dragOver ? "border-wika bg-wika-soft/60" : "border-line bg-slate-50 hover:border-wika/50",
                )}
              >
                {uploading ? <Loader2 className="size-6 animate-spin text-wika" /> : <Upload className="size-6 text-wika" />}
                <div className="text-xs font-bold text-navy">{uploading ? "Memproses workbook…" : "Tarik & lepas file .xlsx atau klik untuk memilih"}</div>
                <div className="text-[11px] text-muted">Mendukung MG ADPROD (PRACETAK/TP/TL/Titipan) & MG Rekap Distribusi Harian.</div>
                <input ref={fileRef} type="file" accept=".xlsx" multiple className="hidden" onChange={(e) => uploadFiles(e.target.files)} />
              </div>

              {importResult ? (
                <div className="mt-2 rounded-md border border-ok/30 bg-ok-soft p-2.5 text-xs text-ok">
                  <div className="font-bold">Impor selesai:</div>
                  <ul className="mt-1 list-disc pl-4">
                    {importResult.detected.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                  <div className="num mt-1 text-[11px]">
                    Pesanan: {fmtNum(importResult.summary.orders)} · Item: {fmtNum(importResult.summary.items)} · Distribusi: {fmtNum(importResult.summary.distribusi)}
                  </div>
                </div>
              ) : null}
            </div>

            {snap?.backend === "local" ? (
              <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                <span className="text-muted">Mode Demo Lokal (JSON)</span>
                <Button
                  variant="ghost" size="sm"
                  onClick={() => {
                    if (confirm("Kembalikan data demo ke kondisi awal dari file Excel Pasuruan?")) {
                      dispatch({ op: "resetDemo" }, "Data demo dikembalikan ke seed awal.");
                    }
                  }}
                >
                  <RotateCcw className="size-3.5" /> Reset Data Demo
                </Button>
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      {/* Dry-Run Preview Panel */}
      {preview && preview.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pratinjau Payload Dry-Run Google Sheets ({preview.length} Sheet)</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>Tutup Pratinjau</Button>
          </CardHeader>
          <div className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2">
            {preview.map((p, idx) => (
              <button
                key={p.name}
                onClick={() => setPreviewTab(idx)}
                className={cn(
                  "whitespace-nowrap rounded px-2.5 py-1 text-xs font-semibold",
                  previewTab === idx ? "bg-navy text-white" : "bg-slate-100 text-muted hover:text-ink",
                )}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="max-h-72 overflow-auto p-3">
            <table className="w-full border-collapse text-[11px]">
              <tbody>
                {preview[previewTab]?.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-line/60">
                    {r.slice(0, 14).map((c, ci) => (
                      <td key={ci} className="num whitespace-nowrap border-r border-line/50 px-2 py-1">
                        {c !== null && c !== undefined ? String(c) : ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* Live Sync History Log */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat Sinkronisasi & Export</CardTitle>
          <span className="num text-xs text-muted">{fmtNum(snap?.sync_logs.length ?? 0)} catatan</span>
        </CardHeader>
        <div className="overflow-x-auto">
          {!snap?.sync_logs.length ? (
            <EmptyState icon={<RefreshCw className="size-8" />} title="Belum ada riwayat sinkronisasi" hint="Klik Sync Now atau Download Excel untuk mencatat log pertama." />
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[11px] uppercase text-muted">
                  <th className="px-3 py-2 text-left font-bold">Waktu</th>
                  <th className="px-3 py-2 text-left font-bold">Target</th>
                  <th className="px-3 py-2 text-left font-bold">Status</th>
                  <th className="px-3 py-2 text-left font-bold">Sheet Diperbarui</th>
                  <th className="px-3 py-2 text-right font-bold">Baris</th>
                  <th className="px-3 py-2 text-left font-bold">Pesan</th>
                </tr>
              </thead>
              <tbody>
                {snap.sync_logs.map((l) => (
                  <tr key={l.id} className="border-b border-line/60 hover:bg-hover">
                    <td className="num whitespace-nowrap px-3 py-2">{timeLabel(l.synced_at)}</td>
                    <td className="px-3 py-2 font-semibold">{l.target === "GOOGLE_SHEETS" ? "Google Sheets" : "Excel Export"}</td>
                    <td className="px-3 py-2">
                      {l.status === "SUCCESS" ? (
                        <Badge tone="green"><CheckCircle2 className="size-3" /> SUCCESS</Badge>
                      ) : l.status === "DRY_RUN" ? (
                        <Badge tone="amber">DRY_RUN</Badge>
                      ) : (
                        <Badge tone="red"><XCircle className="size-3" /> FAILED</Badge>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-3 py-2 text-muted" title={l.sheets_updated.join(", ")}>{l.sheets_updated.join(", ") || "–"}</td>
                    <td className="num px-3 py-2 text-right font-semibold">{fmtNum(l.rows_synced)}</td>
                    <td className="px-3 py-2 text-muted">{l.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Setup Guide Modal */}
      <Dialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        title="Panduan Koneksi Live: Supabase & Google Sheets"
        description="Salin variabel berikut ke file .env.local lalu restart server Next.js."
      >
        <div className="space-y-4 text-xs">
          <div>
            <div className="mb-1 font-bold text-navy">1. Supabase PostgreSQL (Database & Realtime)</div>
            <pre className="num overflow-x-auto rounded-md bg-navy p-3 text-[11px] text-slate-100">{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>`}</pre>
            <p className="mt-1 text-muted">Jalankan <code>supabase/schema.sql</code> di Supabase SQL Editor, lalu jalankan <code>npm run seed:supabase</code>.</p>
          </div>
          <div>
            <div className="mb-1 font-bold text-navy">2. Google Sheets Service Account (Auto-Sync)</div>
            <pre className="num overflow-x-auto rounded-md bg-navy p-3 text-[11px] text-slate-100">{`GOOGLE_SERVICE_ACCOUNT_EMAIL=wika-sync@<project>.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
GOOGLE_SPREADSHEET_ID=<spreadsheet-id>`}</pre>
            <p className="mt-1 text-muted">Bagikan (Share) Google Spreadsheet target ke alamat email Service Account dengan akses <b>Editor</b>.</p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
