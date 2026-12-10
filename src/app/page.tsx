"use client";
import * as React from "react";
import { CalendarDays, CloudCheck, CloudOff, Database, ExternalLink, PanelLeft } from "lucide-react";
import { useData } from "@/components/providers/data-provider";
import { timeLabel } from "@/components/controls";
import { Badge, Button } from "@/components/ui/ui";
import { weekLabel } from "@/lib/wika";

export default function WelcomeWorkspacePage() {
  const { snap, minggu, sheetsUrl } = useData();
  const [todayLabel, setTodayLabel] = React.useState("");

  React.useEffect(() => {
    setTodayLabel(
      new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    );
  }, []);

  const lastSync = snap?.sync_logs.find((l) => l.target === "GOOGLE_SHEETS");
  const isSupabase = snap?.backend === "supabase";

  return (
    <div className="mx-auto max-w-6xl space-y-5 py-2 md:py-4">
      {/* Hero Welcome Card (Frosted Glass) */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-md">
        <div className="grid items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
            <span className="num inline-flex w-fit items-center gap-2 rounded-full border border-wika/30 bg-wika-soft px-3 py-1 text-[11px] font-bold tracking-wider text-wika-dark">
              PCP - PSR - PEP • PLANT 2F PASURUAN
            </span>
            <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-navy sm:text-3xl">
              Selamat Datang di Command Center Otomasi Produksi &amp; Distribusi
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Silakan pilih salah satu modul operasional pada panel menu di sebelah kiri untuk memulai pekerjaan.
            </p>
            <div className="mt-5 inline-flex w-fit items-center gap-2 rounded-lg border border-line bg-slate-50/90 px-3 py-2 text-xs text-slate-600">
              <PanelLeft className="size-4 text-wika" />
              <span>Gunakan sidebar kiri untuk membuka <b>Monitoring</b>, <b>Input SPPrB</b>, <b>Produksi P2 &amp; BA</b>, <b>Distribusi</b>, <b>KORAN</b>, atau <b>Penerimaan</b>.</span>
            </div>
          </div>

          <div className="relative min-h-[210px] overflow-hidden border-t border-slate-200/80 bg-navy lg:col-span-5 lg:min-h-[280px] lg:border-l lg:border-t-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/login-hero-plant.jpg"
              alt="Pabrik Produk Beton Pasuruan Plant 2F"
              className="h-full w-full scale-[1.08] object-cover object-top"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/50 via-transparent to-transparent" />
          </div>
        </div>
      </section>

      {/* 3 Kartu Status Operasional Ringkas */}
      <section aria-label="Status operasional sistem" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* 1. Siklus Kerja Aktif */}
        <div className="rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Siklus Kerja Aktif</span>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-wika-soft text-wika">
              <CalendarDays className="size-4" />
            </span>
          </div>
          <div className="mt-2.5 text-sm font-bold text-navy">{todayLabel || "Memuat tanggal…"}</div>
          <div className="num mt-1 text-xs font-semibold text-wika-dark">{weekLabel(minggu)}</div>
          <div className="mt-2 text-[11px] text-muted">Siklus pelaporan mingguan Kamis s/d Rabu</div>
        </div>

        {/* 2. Status Pusat Data */}
        <div className="rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Status Pusat Data</span>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ok-soft text-ok">
              <Database className="size-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="size-2 rounded-full bg-ok pulse-dot" />
            <span className="text-sm font-bold text-navy">
              {snap ? (isSupabase ? "Supabase PostgreSQL" : "Penyimpanan Lokal (JSON)") : "Menghubungkan…"}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge tone="green">Terhubung Aktif</Badge>
            <span className="text-[11px] text-muted">Single Source of Truth</span>
          </div>
        </div>

        {/* 3. Sinkronisasi Google Sheets */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md">
          <div>
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Sinkronisasi Google Sheets</span>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ok-soft text-ok">
                {lastSync?.status === "SUCCESS" ? <CloudCheck className="size-4" /> : <CloudOff className="size-4 text-muted" />}
              </span>
            </div>
            <div className="mt-2.5 text-sm font-bold text-navy">
              {lastSync ? `Terakhir sync: ${timeLabel(lastSync.synced_at)}` : "Siap disinkronkan"}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              Auto-Sync 6 Master Sheet ADPROD {snap?.settings.auto_sync ? "aktif" : "nonaktif"}
            </div>
          </div>
          <div className="mt-3">
            <Button asChild variant="outline" size="sm" className="w-full border-ok/40 bg-ok-soft text-ok hover:bg-emerald-100">
              <a href={sheetsUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> Buka Google Sheets
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
