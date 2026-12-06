"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, CloudCheck, CloudAlert, CloudOff, ExternalLink, Loader2, RefreshCw, FileSpreadsheet } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { Badge, Button } from "@/components/ui/ui";
import { weekLabel } from "@/lib/wika";
import { cn } from "@/lib/cn";

export function WeekSelector({ className }: { className?: string }) {
  const { minggu, setMinggu } = useData();
  const weeks = Array.from({ length: 13 }, (_, i) => 38 + i);
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button variant="outline" size="icon" aria-label="Minggu sebelumnya" onClick={() => setMinggu(minggu - 1)}><ChevronLeft className="size-4" /></Button>
      <select
        value={minggu} onChange={(e) => setMinggu(Number(e.target.value))} aria-label="Pilih minggu"
        className="focus-ring num min-h-[44px] min-w-0 flex-1 rounded-md border border-line bg-surface px-2 text-xs font-semibold text-navy md:min-h-9 md:w-auto md:flex-none md:text-[13px]"
      >
        {(weeks.includes(minggu) ? weeks : [...weeks, minggu].sort((a, b) => a - b)).map((w) => <option key={w} value={w}>{weekLabel(w)}</option>)}
      </select>
      <Button variant="outline" size="icon" aria-label="Minggu berikutnya" onClick={() => setMinggu(minggu + 1)}><ChevronRight className="size-4" /></Button>
    </div>
  );
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "–";
  return d.toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function SyncPill({ withButton = true }: { withButton?: boolean }) {
  const { snap, syncing, syncNow, sheetsUrl } = useData();
  const last = snap?.sync_logs.find((l) => l.target === "GOOGLE_SHEETS");
  const configured = snap?.sheets.configured;
  let tone: "green" | "amber" | "red" | "neutral" = "neutral";
  let label = "Belum pernah sinkron";
  let Icon = CloudOff;
  if (syncing) { tone = "blue" as never; label = "Menyinkronkan…"; Icon = Loader2; }
  else if (last) {
    if (last.status === "SUCCESS") { tone = "green"; Icon = CloudCheck; label = `Tersinkron ${timeLabel(last.synced_at)}`; }
    else if (last.status === "DRY_RUN") { tone = "amber"; Icon = CloudAlert; label = `Dry-run ${timeLabel(last.synced_at)}`; }
    else { tone = "red"; Icon = CloudAlert; label = `Gagal ${timeLabel(last.synced_at)}`; }
  }
  const toneCls = { green: "border-ok/30 bg-ok-soft text-ok", amber: "border-warn/30 bg-warn-soft text-warn", red: "border-alert/30 bg-alert-soft text-alert", neutral: "border-line bg-surface text-muted", blue: "border-wika/30 bg-wika-soft text-wika" }[tone as string];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={cn("inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold", toneCls)} title={last?.message}>
        <Icon className={cn("size-4", syncing && "animate-spin")} />
        <span className="num whitespace-nowrap">{label}</span>
        {!configured && !syncing ? <Badge tone="outline" className="ml-0.5">dry-run</Badge> : null}
      </span>
      {withButton ? (
        <>
          <Button variant="outline" size="sm" className="min-h-[36px]" onClick={() => syncNow()} disabled={syncing}>
            <RefreshCw className={cn("size-3.5", syncing && "animate-spin")} /> Sync Sheets
          </Button>
          <Button asChild variant="outline" size="sm" className="min-h-[36px] border-ok/40 bg-ok-soft text-ok hover:bg-emerald-100">
            <a href={sheetsUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5" /> Buka Google Sheets
            </a>
          </Button>
        </>
      ) : null}
    </div>
  );
}

export function ExportButton({
  type = "master",
  label = "Export Excel (.xlsx)",
  variant = "navy",
  size = "md",
  tanggal,
}: {
  type?: "master" | "produksi" | "distribusi";
  label?: string;
  variant?: "navy" | "outline" | "primary";
  size?: "sm" | "md";
  tanggal?: string;
}) {
  const { minggu } = useData();
  const qs = new URLSearchParams({ type, minggu: String(minggu) });
  if (tanggal) qs.set("tanggal", tanggal);
  return (
    <Button asChild variant={variant} size={size}>
      <a href={`/api/export/excel?${qs.toString()}`} download>
        <FileSpreadsheet className="size-4" /> {label}
      </a>
    </Button>
  );
}
