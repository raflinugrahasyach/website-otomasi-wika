"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardList, ExternalLink, Eye, FileSpreadsheet, Factory, Gauge, Lock, LogOut, PackageSearch, RefreshCw, Truck, Smartphone, Users, Layers,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { AUTH_USER } from "@/lib/auth";
import { useData, type DemoMode } from "@/components/providers/data-provider";
import { WikaLogo } from "./wika-logo";

const NAV = [
  { href: "/", label: "Monitoring", short: "Monitor", icon: Gauge },
  { href: "/produksi", label: "Produksi P-2", short: "P-2", icon: Factory },
  { href: "/distribusi", label: "Distribusi & Rit", short: "Distribusi", icon: Truck },
  { href: "/pesanan", label: "Pesanan & Titipan", short: "Pesanan", icon: ClipboardList },
  { href: "/integrasi", label: "Integrasi & Export", short: "Integrasi", icon: FileSpreadsheet },
] as const;

export const MODES: Record<DemoMode, { label: string; short: string; icon: typeof Layers; home: string; allowed: string[]; primary: string[]; desc: string }> = {
  full: { label: "Semua Modul (Full System)", short: "Semua Modul", icon: Layers, home: "/", allowed: ["/", "/produksi", "/distribusi", "/pesanan", "/integrasi"], primary: [], desc: "Seluruh modul terbuka." },
  p2: { label: "Lapangan: Operator P-2 (Mobile View)", short: "Operator P-2", icon: Smartphone, home: "/produksi", allowed: ["/produksi", "/"], primary: ["/produksi"], desc: "KKR / Koord. Jalur: input Form P-2 dari ponsel." },
  dist: { label: "Lapangan: Tim Distribusi", short: "Tim Distribusi", icon: Users, home: "/distribusi", allowed: ["/distribusi", "/pesanan", "/"], primary: ["/distribusi"], desc: "Input ritase & cek stock aktif / titipan." },
  exec: { label: "Eksekutif: Manajer & ADPROD", short: "Eksekutif", icon: Eye, home: "/", allowed: ["/", "/pesanan", "/integrasi", "/produksi"], primary: ["/", "/integrasi"], desc: "Monitoring, persetujuan P-2, ekspor & integrasi." },
};

function ModeSwitcher() {
  const { mode, setMode } = useData();
  const router = useRouter();
  return (
    <label className="relative flex items-center gap-2" title="Mode Tampilan Demo (perspektif peran)">
      <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-muted lg:inline">Mode Tampilan Demo</span>
      <select
        aria-label="Mode Tampilan Demo"
        value={mode}
        onChange={(e) => { const m = e.target.value as DemoMode; setMode(m); router.push(MODES[m].home); }}
        className="focus-ring min-h-[40px] max-w-[11.5rem] truncate rounded-md border border-line bg-surface py-1.5 pl-2.5 pr-7 text-xs font-semibold text-navy sm:max-w-none"
      >
        {(Object.keys(MODES) as DemoMode[]).map((k) => (
          <option key={k} value={k}>{MODES[k].label}</option>
        ))}
      </select>
    </label>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, snap, sheetsUrl, syncing, syncNow, refreshing, refresh } = useData();
  const [loggingOut, setLoggingOut] = React.useState(false);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/login";
    }
  }

  const m = MODES[mode];
  const phone = mode === "p2";
  const items = NAV;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const mobileItems = mode === "full" ? items : items.filter((i) => m.allowed.includes(i.href));

  return (
    <div className="flex min-h-screen flex-col">
      {/* top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-2 px-3 md:px-5">
          <Link href="/" prefetch={true} className="flex min-w-0 items-center gap-3">
            <WikaLogo className="h-7 shrink-0 md:h-8" />
            <span className="hidden h-6 w-px bg-line sm:block" />
            <span className="num hidden whitespace-nowrap rounded bg-navy px-2 py-1 text-[10px] font-semibold tracking-wider text-white sm:inline-block">
              PPB PASURUAN • PLANT 2F
            </span>
          </Link>
          <div className="flex items-center gap-1.5 md:gap-2">
            <button
              type="button"
              onClick={() => refresh(true)}
              disabled={refreshing}
              title="Refresh data dari server"
              className="focus-ring hidden min-h-[38px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-semibold text-slate-700 hover:bg-hover disabled:opacity-50 lg:inline-flex"
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
              <span className="hidden 2xl:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => syncNow()}
              disabled={syncing}
              title="Sinkronisasi ke Google Sheets"
              className="focus-ring hidden min-h-[38px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-semibold text-navy hover:bg-hover disabled:opacity-50 xl:inline-flex"
            >
              <RefreshCw className={cn("size-3.5 text-wika", syncing && "animate-spin")} />
              <span>Sync Sheets</span>
            </button>
            <a
              href={sheetsUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka Live Google Sheets di tab baru"
              className="focus-ring hidden min-h-[38px] items-center gap-1.5 rounded-md border border-ok/40 bg-ok-soft px-2.5 text-xs font-semibold text-ok transition-colors hover:bg-emerald-100 md:inline-flex"
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden lg:inline">Buka Google Sheets</span>
              <span className="lg:hidden">Sheets</span>
            </a>
            <ModeSwitcher />
            <span className="hidden h-6 w-px bg-line md:block" />
            <div className="hidden items-center gap-2 md:flex">
              <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white" title={AUTH_USER.email}>
                {AUTH_USER.initials}
              </span>
              <div className="hidden leading-tight 2xl:block">
                <div className="text-xs font-bold text-navy">{AUTH_USER.name}</div>
                <div className="num text-[10px] text-muted">{AUTH_USER.unit}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Keluar dari Command Center"
              className="focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-alert/40 hover:bg-alert-soft hover:text-alert disabled:opacity-50"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">{loggingOut ? "Keluar…" : "Keluar"}</span>
            </button>
          </div>
        </div>
        {mode !== "full" ? (
          <div className="flex items-center gap-2 border-t border-line bg-wika-soft px-3 py-1.5 text-[11px] text-wika-dark md:px-5">
            <Eye className="size-3.5 shrink-0" />
            <span className="truncate"><b>{m.short}</b> — {m.desc} <span className="hidden sm:inline">Hak akses sebenarnya (RBAC) aktif di Fase 2.</span></span>
          </div>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1">
        {/* sidebar */}
        {!phone ? (
          <aside className="no-print sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 flex-col bg-navy px-3 py-4 md:flex">
            <nav className="flex flex-1 flex-col gap-1">
              {items.map((it) => {
                const allowed = m.allowed.includes(it.href);
                const primary = m.primary.includes(it.href);
                const Icon = it.icon;
                const cls = cn(
                  "group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold transition-colors",
                  isActive(it.href) ? "bg-white/10 text-white" : allowed ? "text-slate-300 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-slate-500",
                );
                const inner = (
                  <>
                    <Icon className={cn("size-4.5", primary && "text-sky-300")} />
                    <span className="flex-1">{it.label}</span>
                    {!allowed ? <Lock className="size-3.5" /> : primary ? <span className="size-1.5 rounded-full bg-sky-300" /> : null}
                  </>
                );
                return allowed ? (
                  <Link key={it.href} href={it.href} prefetch={true} className={cls} aria-current={isActive(it.href) ? "page" : undefined}>{inner}</Link>
                ) : (
                  <span key={it.href} className={cls} title="Di luar peran pada mode demo ini">{inner}</span>
                );
              })}
            </nav>
            <div className="rounded-md border border-white/10 p-3 text-[11px] text-slate-400">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-200">
                <PackageSearch className="size-3.5" /> Penyimpanan
              </div>
              <div className="num">{snap ? (snap.backend === "supabase" ? "Supabase PostgreSQL" : "Lokal (JSON) — demo") : "…"}</div>
            </div>
          </aside>
        ) : null}

        <main className={cn("min-w-0 flex-1 px-3 pb-24 pt-4 md:px-6 md:pb-10", phone && "mx-auto w-full max-w-[480px] border-x border-line bg-canvas")}>
          {children}
        </main>
      </div>

      {/* mobile bottom nav */}
      <nav
        className={cn("no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]", !phone && "md:hidden", phone && "mx-auto max-w-[480px]")}
        aria-label="Navigasi utama"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}>
          {mobileItems.map((it) => {
            const Icon = it.icon;
            const active = isActive(it.href);
            const primary = m.primary.includes(it.href);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  prefetch={true}
                  className={cn("flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold", active ? "text-wika" : primary ? "text-navy" : "text-muted")}
                >
                  <Icon className="size-5" />
                  {it.short}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
