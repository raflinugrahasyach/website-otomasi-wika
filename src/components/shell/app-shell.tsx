"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDownCircle, ArrowLeft, ArrowUpCircle, Boxes, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, ExternalLink, Eye, Factory, FilePlus2, FileSpreadsheet, Fuel, Gauge, Layers, LayoutGrid, Lock, LogOut, PackageCheck, PackageSearch, RefreshCw, Smartphone, Truck, Users, Wrench,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { AUTH_USER } from "@/lib/auth";
import { useData, type DemoMode } from "@/components/providers/data-provider";
import { BrandLogo } from "./wika-logo";

const DASHBOARD_SMS_URL =
  "https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec";
const MATERIAL_STRATEGIS_URL = "https://material-strategis-wika-pasuruan.vercel.app/";

const MATERIAL_SUBS = [
  { href: "/penerimaan/material/pendatangan", label: "Pendatangan Material", icon: ArrowDownCircle },
  { href: "/penerimaan/material/pemakaian", label: "Pemakaian / Hari", icon: ArrowUpCircle },
] as const;

const PENERIMAAN_ITEMS = [
  { href: "/penerimaan/material/pendatangan", prefix: "/penerimaan/material", label: "Material", icon: Boxes, children: MATERIAL_SUBS },
  { href: "/penerimaan/suku-cadang", prefix: "/penerimaan/suku-cadang", label: "Suku Cadang", icon: Wrench, children: null },
  { href: "/penerimaan/bbm", prefix: "/penerimaan/bbm", label: "BBM", icon: Fuel, children: null },
] as const;

type NavEntry =
  | { kind: "link"; href: string; label: string; short: string; icon: typeof Gauge }
  | { kind: "monitoring"; key: string; prefix: string; label: string; short: string; icon: typeof Gauge }
  | { kind: "penerimaan"; key: string; prefix: string; label: string; short: string; icon: typeof PackageCheck };

const NAV: NavEntry[] = [
  { kind: "monitoring", key: "monitoring", prefix: "/monitoring", label: "Monitoring", short: "Monitor", icon: Gauge },
  { kind: "link", href: "/spprb", label: "Input SPPrB", short: "SPPrB", icon: FilePlus2 },
  { kind: "link", href: "/produksi", label: "Produksi P2 dan BA", short: "P2 & BA", icon: Factory },
  { kind: "link", href: "/distribusi", label: "Distribusi & Rit", short: "Distribusi", icon: Truck },
  { kind: "link", href: "/koran", label: "KORAN", short: "KORAN", icon: ClipboardList },
  { kind: "penerimaan", key: "penerimaan", prefix: "/penerimaan", label: "PENDATANGAN & PENERIMAAN", short: "Penerimaan", icon: PackageCheck },
  { kind: "link", href: "/integrasi", label: "Integrasi & Export", short: "Integrasi", icon: FileSpreadsheet },
];

export const MODES: Record<DemoMode, { label: string; short: string; icon: typeof Layers; home: string; allowed: string[]; primary: string[]; desc: string }> = {
  full: { label: "Semua Modul (Full System)", short: "Semua Modul", icon: Layers, home: "/", allowed: ["/", "/monitoring", "/spprb", "/produksi", "/distribusi", "/koran", "/penerimaan", "/integrasi"], primary: [], desc: "Seluruh modul terbuka." },
  p2: { label: "Lapangan: Operator P-2 (Mobile View)", short: "Operator P-2", icon: Smartphone, home: "/produksi", allowed: ["/", "/spprb", "/produksi", "/monitoring", "/penerimaan"], primary: ["/produksi"], desc: "KKR / Koord. Jalur: input Form P-2 dari ponsel." },
  dist: { label: "Lapangan: Tim Distribusi", short: "Tim Distribusi", icon: Users, home: "/distribusi", allowed: ["/", "/distribusi", "/koran", "/monitoring", "/penerimaan"], primary: ["/distribusi"], desc: "Input ritase & cek stock aktif / titipan." },
  exec: { label: "Eksekutif: Manajer & ADPROD", short: "Eksekutif", icon: Eye, home: "/monitoring", allowed: ["/", "/monitoring", "/spprb", "/koran", "/integrasi", "/produksi", "/penerimaan"], primary: ["/monitoring", "/integrasi"], desc: "Monitoring, persetujuan P-2, ekspor & integrasi." },
};

function ModeSwitcher() {
  const { mode, setMode } = useData();
  const router = useRouter();
  return (
    <label className="relative flex items-center gap-2" title="Mode Tampilan (perspektif peran)">
      <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-muted lg:inline">Mode Tampilan</span>
      <select
        aria-label="Mode Tampilan"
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

function isFinePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: fine)").matches;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, snap, sheetsUrl, syncing, syncNow, refreshing, refresh } = useData();
  const [loggingOut, setLoggingOut] = React.useState(false);

  // Hover dropdown & sidebar collapse states
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [monitoringOpen, setMonitoringOpen] = React.useState(false);
  const [penerimaanOpen, setPenerimaanOpen] = React.useState(false);
  const [materialOpen, setMaterialOpen] = React.useState(false);
  const [mobileMenu, setMobileMenu] = React.useState<"monitoring" | "penerimaan" | null>(null);

  const monTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const penTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const matTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setMobileMenu(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  React.useEffect(() => () => {
    if (monTimer.current) clearTimeout(monTimer.current);
    if (penTimer.current) clearTimeout(penTimer.current);
    if (matTimer.current) clearTimeout(matTimer.current);
  }, []);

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
  const isPortal = pathname === "/";
  const phone = mode === "p2" && !isPortal;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const mobileItems = mode === "full"
    ? NAV
    : NAV.filter((i) => m.allowed.includes(i.kind === "link" ? i.href : i.prefix));

  const openMon = () => { if (!isFinePointer()) return; if (monTimer.current) clearTimeout(monTimer.current); setMonitoringOpen(true); };
  const closeMon = () => { if (!isFinePointer()) return; if (monTimer.current) clearTimeout(monTimer.current); monTimer.current = setTimeout(() => setMonitoringOpen(false), 150); };
  const openPen = () => { if (!isFinePointer()) return; if (penTimer.current) clearTimeout(penTimer.current); setPenerimaanOpen(true); };
  const closePen = () => { if (!isFinePointer()) return; if (penTimer.current) clearTimeout(penTimer.current); penTimer.current = setTimeout(() => { setPenerimaanOpen(false); setMaterialOpen(false); }, 180); };
  const openMat = () => { if (!isFinePointer()) return; if (matTimer.current) clearTimeout(matTimer.current); setMaterialOpen(true); };
  const closeMat = () => { if (!isFinePointer()) return; if (matTimer.current) clearTimeout(matTimer.current); matTimer.current = setTimeout(() => setMaterialOpen(false), 150); };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Subtle Top Route Progress Bar */}
      <div
        key={`bar-${pathname}`}
        className="no-print route-bar pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-gradient-to-r from-wika via-sky-400 to-ok"
        aria-hidden="true"
      />

      {/* top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="flex h-14 items-center justify-between gap-2 px-3 md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {!phone && !isPortal ? (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? "Tampilkan Sidebar Menu" : "Sembunyikan Sidebar Menu"}
                className="focus-ring hidden min-h-[36px] items-center gap-1 rounded-md border border-line bg-surface px-2 text-xs font-semibold text-navy transition-colors hover:border-wika/50 hover:bg-wika-soft hover:text-wika-dark md:inline-flex"
              >
                {sidebarCollapsed ? (
                  <>
                    <ChevronRight className="size-4" />
                    <span>Tampilkan Menu</span>
                  </>
                ) : (
                  <ChevronLeft className="size-4" />
                )}
              </button>
            ) : null}
            <Link href="/" prefetch={true} className="flex min-w-0 items-center gap-3" title="Kembali ke Portal Menu Utama">
              <BrandLogo size="md" />
            </Link>
            {!isPortal ? (
              <Link
                href="/"
                prefetch={true}
                className="focus-ring hidden min-h-[34px] items-center gap-1.5 rounded-md border border-wika/30 bg-wika-soft/70 px-2.5 text-xs font-semibold text-wika-dark transition-colors hover:bg-wika hover:text-white sm:inline-flex"
              >
                <LayoutGrid className="size-3.5" />
                <span>Kembali ke Menu</span>
              </Link>
            ) : null}
          </div>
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
            <span className="truncate"><b>{m.short}</b> — {m.desc}</span>
          </div>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1">
        {/* sidebar (disembunyikan di halaman Portal Menu Utama `/` atau saat collapsed) */}
        {!phone && !isPortal && !sidebarCollapsed ? (
          <aside className="no-print sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 flex-col bg-navy px-3 py-3 md:flex">
            {/* Tombol Kembali ke Menu + Hide Sidebar */}
            <div className="mb-2.5 flex items-center gap-1.5 border-b border-white/10 pb-2.5">
              <Link
                href="/"
                prefetch={true}
                className="focus-ring flex flex-1 items-center gap-2 rounded-md bg-white/10 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-wika"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
                <span>Kembali ke Menu</span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Sembunyikan Sidebar"
                aria-label="Sembunyikan Sidebar"
                className="focus-ring grid size-8 shrink-0 place-items-center rounded-md border border-white/15 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft className="size-4" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
              {NAV.map((it) => {
                /* 1. Hover Dropdown: Monitoring */
                if (it.kind === "monitoring") {
                  const allowed = m.allowed.includes(it.prefix);
                  const active = pathname.startsWith(it.prefix);
                  const Icon = it.icon;
                  return (
                    <div key={it.key} className="relative" onMouseEnter={openMon} onMouseLeave={closeMon}>
                      <button
                        type="button"
                        disabled={!allowed}
                        onClick={() => allowed && setMonitoringOpen((o) => !o)}
                        className={cn(
                          "group flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-[13px] font-semibold transition-colors",
                          active ? "bg-white/12 text-white" : allowed ? "text-slate-300 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-slate-500",
                        )}
                        aria-expanded={monitoringOpen}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 truncate">{it.label}</span>
                        {!allowed ? <Lock className="size-3.5" /> : <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", monitoringOpen && "rotate-180")} />}
                      </button>

                      {allowed && monitoringOpen ? (
                        <div className="mt-1 space-y-0.5 overflow-hidden rounded-lg border border-white/25 bg-white/90 p-1.5 shadow-xl backdrop-blur-md slide-up">
                          <Link
                            href="/monitoring"
                            prefetch={true}
                            onClick={() => setMonitoringOpen(false)}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors",
                              pathname === "/monitoring" ? "bg-wika text-white shadow-sm" : "text-navy hover:bg-wika-soft hover:text-wika-dark",
                            )}
                          >
                            <span>Produksi Harian (Dashboard)</span>
                          </Link>
                          <a
                            href={DASHBOARD_SMS_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setMonitoringOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-semibold text-navy transition-colors hover:bg-ok-soft hover:text-ok"
                          >
                            <span>Dashboard SMS</span>
                            <ExternalLink className="size-3 shrink-0 opacity-70" />
                          </a>
                          <a
                            href={MATERIAL_STRATEGIS_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setMonitoringOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-semibold text-navy transition-colors hover:bg-wika-soft hover:text-wika-dark"
                          >
                            <span>Material Strategis (Website)</span>
                            <ExternalLink className="size-3 shrink-0 opacity-70" />
                          </a>
                        </div>
                      ) : null}
                    </div>
                  );
                }

                /* 2. Hover Dropdown: Pendatangan & Penerimaan (with Material sub-dropdown) */
                if (it.kind === "penerimaan") {
                  const allowed = m.allowed.includes(it.prefix);
                  const active = pathname.startsWith(it.prefix);
                  const Icon = it.icon;
                  return (
                    <div key={it.key} className="relative" onMouseEnter={openPen} onMouseLeave={closePen}>
                      <button
                        type="button"
                        disabled={!allowed}
                        onClick={() => allowed && setPenerimaanOpen((o) => !o)}
                        className={cn(
                          "group flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-[13px] font-semibold transition-colors",
                          active ? "bg-white/12 text-white" : allowed ? "text-slate-300 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-slate-500",
                        )}
                        aria-expanded={penerimaanOpen}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 leading-tight">{it.label}</span>
                        {!allowed ? <Lock className="size-3.5" /> : <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", penerimaanOpen && "rotate-180")} />}
                      </button>

                      {allowed && (penerimaanOpen || active) ? (
                        <div className={cn(
                          "mt-1 space-y-0.5 overflow-hidden rounded-lg p-1.5",
                          penerimaanOpen ? "border border-white/25 bg-white/90 shadow-xl backdrop-blur-md slide-up" : "pl-3",
                        )}>
                          {PENERIMAAN_ITEMS.map((sub) => {
                            const SubIcon = sub.icon;
                            const subActive = pathname.startsWith(sub.prefix);
                            if (sub.children) {
                              return (
                                <div key={sub.prefix} onMouseEnter={openMat} onMouseLeave={closeMat}>
                                  <Link
                                    href={sub.href}
                                    prefetch={true}
                                    className={cn(
                                      "flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors",
                                      penerimaanOpen
                                        ? subActive ? "bg-wika text-white" : "text-navy hover:bg-wika-soft hover:text-wika-dark"
                                        : subActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                                    )}
                                  >
                                    <SubIcon className="size-3.5 shrink-0" />
                                    <span className="flex-1">{sub.label}</span>
                                    <ChevronRight className={cn("size-3 shrink-0 transition-transform", (materialOpen || subActive) && "rotate-90")} />
                                  </Link>
                                  {(materialOpen || subActive) ? (
                                    <div className="mt-0.5 space-y-0.5 pl-4">
                                      {sub.children.map((ms) => {
                                        const MsIcon = ms.icon;
                                        const msActive = pathname === ms.href;
                                        return (
                                          <Link
                                            key={ms.href}
                                            href={ms.href}
                                            prefetch={true}
                                            onClick={() => { setPenerimaanOpen(false); setMaterialOpen(false); }}
                                            className={cn(
                                              "flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors",
                                              penerimaanOpen
                                                ? msActive ? "bg-navy text-white" : "text-slate-700 hover:bg-wika-soft hover:text-wika-dark"
                                                : msActive ? "bg-wika text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                                            )}
                                          >
                                            <MsIcon className="size-3 shrink-0" />
                                            <span>{ms.label}</span>
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            }
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                prefetch={true}
                                onClick={() => setPenerimaanOpen(false)}
                                className={cn(
                                  "flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors",
                                  penerimaanOpen
                                    ? subActive ? "bg-wika text-white shadow-sm" : "text-navy hover:bg-wika-soft hover:text-wika-dark"
                                    : subActive ? "bg-wika text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                                )}
                              >
                                <SubIcon className="size-3.5 shrink-0" />
                                <span>{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                }

                /* 3. Standard Sidebar Link */
                const allowed = m.allowed.includes(it.href);
                const primary = m.primary.includes(it.href);
                const Icon = it.icon;
                const cls = cn(
                  "group flex items-center gap-2.5 rounded-md px-3 py-2.5 text-[13px] font-semibold transition-colors",
                  isActive(it.href) ? "bg-white/12 text-white" : allowed ? "text-slate-300 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-slate-500",
                );
                const inner = (
                  <>
                    <Icon className={cn("size-4 shrink-0", primary && "text-sky-300")} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {!allowed ? <Lock className="size-3.5" /> : primary ? <span className="size-1.5 rounded-full bg-sky-300" /> : null}
                  </>
                );
                return allowed ? (
                  <Link key={it.href} href={it.href} prefetch={true} className={cls} aria-current={isActive(it.href) ? "page" : undefined}>
                    {inner}
                  </Link>
                ) : (
                  <span key={it.href} className={cls} title="Di luar peran pada mode tampilan ini">{inner}</span>
                );
              })}
            </nav>
            <div className="rounded-md border border-white/10 p-3 text-[11px] text-slate-400">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-200">
                <PackageSearch className="size-3.5" /> Penyimpanan
              </div>
              <div className="num">{snap ? (snap.backend === "supabase" ? "Supabase PostgreSQL" : "Lokal (JSON)") : "…"}</div>
            </div>
          </aside>
        ) : null}

        <main className={cn("min-w-0 flex-1 px-3 pb-24 pt-4 md:px-6 md:pb-10", phone && "mx-auto w-full max-w-[480px] border-x border-line bg-canvas")}>
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Dropdown Popovers */}
      {mobileMenu === "monitoring" ? (
        <div className="no-print fixed inset-x-3 bottom-16 z-40 rounded-xl border border-slate-200/80 bg-white/95 p-2.5 shadow-2xl backdrop-blur-md slide-up md:hidden">
          <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-muted">Monitoring</div>
          <div className="grid gap-1.5">
            <Link href="/monitoring" onClick={() => setMobileMenu(null)} className="rounded-lg border border-wika/30 bg-wika-soft px-3 py-2 text-xs font-bold text-wika-dark">
              Produksi Harian (Dashboard)
            </Link>
            <a href={DASHBOARD_SMS_URL} target="_blank" rel="noopener noreferrer" onClick={() => setMobileMenu(null)} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">
              <span>Dashboard SMS</span><ExternalLink className="size-3.5" />
            </a>
            <a href={MATERIAL_STRATEGIS_URL} target="_blank" rel="noopener noreferrer" onClick={() => setMobileMenu(null)} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">
              <span>Material Strategis (Website)</span><ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      ) : null}

      {mobileMenu === "penerimaan" ? (
        <div className="no-print fixed inset-x-3 bottom-16 z-40 rounded-xl border border-slate-200/80 bg-white/95 p-2.5 shadow-2xl backdrop-blur-md slide-up md:hidden">
          <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-muted">Pendatangan &amp; Penerimaan</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Link href="/penerimaan/material/pendatangan" onClick={() => setMobileMenu(null)} className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">Pendatangan Material</Link>
            <Link href="/penerimaan/material/pemakaian" onClick={() => setMobileMenu(null)} className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">Pemakaian / Hari</Link>
            <Link href="/penerimaan/suku-cadang" onClick={() => setMobileMenu(null)} className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">Suku Cadang</Link>
            <Link href="/penerimaan/bbm" onClick={() => setMobileMenu(null)} className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-navy">BBM</Link>
          </div>
        </div>
      ) : null}

      {/* mobile bottom nav (disembunyikan di halaman Portal Menu Utama `/`) */}
      {!isPortal ? (
        <nav
          className={cn("no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]", !phone && "md:hidden", phone && "mx-auto max-w-[480px]")}
          aria-label="Navigasi utama"
        >
          <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}>
            {mobileItems.map((it) => {
              const Icon = it.icon;
              if (it.kind === "monitoring" || it.kind === "penerimaan") {
                const active = pathname.startsWith(it.prefix);
                const isOpen = mobileMenu === it.kind;
                return (
                  <li key={it.key}>
                    <button
                      type="button"
                      onClick={() => setMobileMenu(isOpen ? null : it.kind)}
                      className={cn("flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold", active || isOpen ? "text-wika" : "text-muted")}
                    >
                      <Icon className="size-5" />
                      {it.short}
                    </button>
                  </li>
                );
              }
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
      ) : null}
    </div>
  );
}
