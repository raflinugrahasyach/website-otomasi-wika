"use client";
import * as React from "react";
import {
  CheckCircle2, CloudAlert, CloudCheck, ExternalLink, FileSpreadsheet, HelpCircle, History, Loader2, RefreshCw, RotateCcw, Save, Upload, XCircle,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { ExportButton, timeLabel } from "@/components/controls";
import {
  Badge, Button, Card, CardBody, CardHeader, CardTitle, Dialog, EmptyState, Field, Input, PageHeader, Segmented, Switch,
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
  const [syncingTarget, setSyncingTarget] = React.useState<"matgis" | "stockyard" | null>(null);

  async function syncExternalTarget(target: "matgis" | "stockyard") {
    setSyncingTarget(target);
    try {
      const res = await fetch("/api/sync/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = await res.json();
      await refresh();
      toast(json.message ?? "Sinkronisasi selesai", json.status === "FAILED" ? "err" : json.status === "DRY_RUN" ? "info" : "ok");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Sinkronisasi gagal", "err");
    } finally {
      setSyncingTarget(null);
    }
  }

  // Import Excel state (Upsert vs Append)
  const [importMode, setImportMode] = React.useState<"upsert" | "append">("upsert");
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
      fd.append("mode", importMode);
      fd.append("tanggal", snap?.meta.as_of ?? "2026-11-24");
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/import/excel", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal mengimpor Excel");
      setImportResult({ detected: json.detected ?? [], summary: json.summary ?? {} });
      await refresh();
      toast(
        importMode === "upsert"
          ? "Batch Update / Upsert Excel berhasil diperbarui ke database."
          : "Impor Excel berhasil ditambahkan ke database.",
        "ok",
      );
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
        subtitle="Sinkronisasi otomatis 6 sheet ADPROD, ekspor Excel (.xlsx) berformula hidup, batch update/upsert Excel & audit perubahan."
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
                <div className="text-xs text-muted">Otomatis menyinkronkan ke Google Sheets (~2,5 detik setelah setiap input/edit P2, distribusi, atau KORAN).</div>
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

            <div className="space-y-2">
              {/* Target 1: Master Monitoring 6 Sheet */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ok/30 bg-ok-soft/70 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-navy">1. Master Monitoring (6 Sheet ADPROD)</div>
                  <div className="text-[11px] text-muted">
                    <b>PRACETAK</b>, <b>TP KOTAK</b>, <b>TP.BULAT</b>, <b>TL.2026</b>, <b>LAPORAN STOCK TITIPAN</b>, <b>PROYEK BERJALAN</b>.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button asChild variant="outline" size="sm" className="border-ok/40 bg-surface text-ok hover:bg-ok-soft">
                    <a href={sheetsUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" /> Buka Sheet
                    </a>
                  </Button>
                  <Button size="sm" onClick={handleSyncNow} disabled={syncing}>
                    {syncing ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                    Sync Master
                  </Button>
                </div>
              </div>

              {/* Target 2: Material Strategis (MATGIS) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-wika/30 bg-wika-soft/50 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-navy">2. Material Strategis (MATGIS)</div>
                  <div className="num text-[10px] text-muted">Sheet ID: 186oiNdNlAr-O0kDhsP7PA3lAOOl0ZCVk3DR8CG6gStw</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button asChild variant="outline" size="sm">
                    <a href="https://material-strategis-wika-pasuruan.vercel.app/" target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" /> Buka Web
                    </a>
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => syncExternalTarget("matgis")} disabled={syncingTarget === "matgis"}>
                    {syncingTarget === "matgis" ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                    Sync MATGIS
                  </Button>
                </div>
              </div>

              {/* Target 3: Stockyard / SMS (Opname Pasuruan) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-navy">3. Stockyard / SMS (Opname Pasuruan)</div>
                  <div className="num text-[10px] text-muted">Sheet ID: 18CQf98j5hgAwQp8HGG5L3nMWYG_0wOXq8Fn36ZBu8f8</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href="https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-3.5" /> Buka SMS
                    </a>
                  </Button>
                  <Button size="sm" variant="navy" onClick={() => syncExternalTarget("stockyard")} disabled={syncingTarget === "stockyard"}>
                    {syncingTarget === "stockyard" ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                    Sync Stockyard
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-muted">
              <span>Status koneksi Service Account: <b className={health?.health.ok ? "text-ok" : "text-warn"}>{health?.health.message ?? "Memeriksa…"}</b></span>
            </div>
          </CardBody>
        </Card>

        {/* Export & Batch Upsert Import Center */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="size-4 text-wika" /> Export &amp; Batch Update Excel</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wide text-muted">1-Click Native Excel Export (.xlsx dengan formula)</div>
              <div className="grid gap-2">
                <ExportButton type="master" label="Download Master Monitoring (.xlsx)" variant="navy" />
                <ExportButton type="produksi" label="Download Rekap Produksi P2 & BA (.xlsx)" variant="primary" />
                <ExportButton type="distribusi" label="Download Rekap Distribusi & Ritase (.xlsx)" variant="outline" />
                <Button asChild variant="outline">
                  <a href={`/api/export/excel?type=inventory&kategori=MATERIAL&tanggal=${snap?.meta.as_of ?? "2026-11-24"}`} download>
                    <FileSpreadsheet className="size-4" /> Download Stok Material MATGIS (.xlsx)
                  </a>
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-line pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Batch Import / Update Excel (.xlsx)</span>
                <Segmented<"upsert" | "append">
                  value={importMode}
                  onChange={setImportMode}
                  options={[
                    { value: "upsert", label: "Mode Update / Upsert" },
                    { value: "append", label: "Tambah Baru" },
                  ]}
                />
              </div>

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
                <div className="text-[11px] text-muted">Mendukung Master ADPROD (MG), Rekap Distribusi Harian, dan MATGIS (sheet Update).</div>
                <input ref={fileRef} type="file" accept=".xlsx" multiple className="hidden" onChange={(e) => uploadFiles(e.target.files)} />
              </div>

              {importResult ? (
                <div className="mt-2 rounded-md border border-ok/30 bg-ok-soft p-2.5 text-xs text-ok">
                  <div className="font-bold">Impor selesai ({importMode === "upsert" ? "Update / Upsert" : "Tambah Baru"}):</div>
                  <ul className="mt-1 list-disc pl-4">
                    {importResult.detected.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                  <div className="num mt-1 text-[11px]">
                    Pesanan: {fmtNum(importResult.summary.orders ?? 0)} · Item: {fmtNum(importResult.summary.items ?? 0)} · Distribusi: {fmtNum(importResult.summary.distribusi ?? 0)} · Material: {fmtNum(importResult.summary.material ?? 0)}
                  </div>
                </div>
              ) : null}
            </div>

            {snap?.backend === "local" ? (
              <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                <span className="text-muted">Mode Lokal (JSON)</span>
                <Button
                  variant="ghost" size="sm"
                  onClick={() => {
                    if (confirm("Kembalikan data lokal ke kondisi awal dari file seed Pasuruan & MATGIS?")) {
                      dispatch({ op: "resetDemo" }, "Data dikembalikan ke seed awal.");
                    }
                  }}
                >
                  <RotateCcw className="size-3.5" /> Reset Data Seed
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

      {/* Audit Trail: Histori Perubahan Data Web */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><History className="size-4 text-wika" /> Riwayat Audit Perubahan Data (Web CRUD)</CardTitle>
          <span className="num text-xs text-muted">{fmtNum(snap?.audit_logs?.length ?? 0)} aktivitas</span>
        </CardHeader>
        <div className="overflow-x-auto">
          {!snap?.audit_logs?.length ? (
            <EmptyState icon={<History className="size-8" />} title="Belum ada riwayat perubahan data" hint="Setiap penambahan, edit, atau penghapusan data dari web otomatis tercatat di sini." />
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[11px] uppercase text-muted">
                  <th className="px-3 py-2 text-left font-bold">Waktu</th>
                  <th className="px-3 py-2 text-left font-bold">Modul</th>
                  <th className="px-3 py-2 text-left font-bold">Aksi</th>
                  <th className="px-3 py-2 text-left font-bold">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody>
                {snap.audit_logs.slice(0, 50).map((a) => (
                  <tr key={a.id} className="border-b border-line/60 hover:bg-hover">
                    <td className="num whitespace-nowrap px-3 py-2 text-muted">{timeLabel(a.created_at)}</td>
                    <td className="px-3 py-2 font-semibold text-navy">{a.modul}</td>
                    <td className="px-3 py-2">
                      <Badge tone={a.aksi === "CREATE" ? "green" : a.aksi === "UPDATE" ? "blue" : "red"}>{a.aksi}</Badge>
                    </td>
                    <td className="px-3 py-2 text-ink">{a.ringkasan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Live Sync History Log */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat Sinkronisasi &amp; Export</CardTitle>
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
            <div className="mb-1 font-bold text-navy">1. Supabase PostgreSQL (Database &amp; Realtime)</div>
            <pre className="num overflow-x-auto rounded-md bg-navy p-3 text-[11px] text-slate-100">{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>`}</pre>
            <p className="mt-1 text-muted">Jalankan <code>supabase/schema.sql</code> dan <code>supabase/migration_v2_matgis.sql</code> di Supabase SQL Editor, lalu jalankan <code>npm run seed:supabase</code>.</p>
          </div>
          <div>
            <div className="mb-1 font-bold text-navy">2. Google Sheets Service Account (Auto-Sync)</div>
            <pre className="num overflow-x-auto rounded-md bg-navy p-3 text-[11px] text-slate-100">{`GOOGLE_SERVICE_ACCOUNT_EMAIL=sync-bot@<project>.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
GOOGLE_SPREADSHEET_ID=<spreadsheet-id>`}</pre>
            <p className="mt-1 text-muted">Bagikan (Share) Google Spreadsheet target ke alamat email Service Account dengan akses <b>Editor</b>.</p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
