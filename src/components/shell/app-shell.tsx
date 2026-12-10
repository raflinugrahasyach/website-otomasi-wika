"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight, Boxes, ChevronDown, ClipboardList, ExternalLink, Eye, Factory, FilePlus2, FileSpreadsheet, Fuel, Gauge, Layers, Lock, LogOut, PackageCheck, PackageSearch, RefreshCw, Smartphone, Truck, Users, Wrench,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { AUTH_USER } from "@/lib/auth";
import { useData, type DemoMode } from "@/components/providers/data-provider";
import { BrandLogo } from "./wika-logo";

const PENERIMAAN_ITEMS = [
  { href: "/penerimaan/material", label: "Material", icon: Boxes },
  { href: "/penerimaan/suku-cadang", label: "Suku Cadang", icon: Wrench },
  { href: "/penerimaan/bbm", label: "BBM", icon: Fuel },
] as const;

type NavEntry =
  | { kind: "link"; href: string; label: string; short: string; icon: typeof Gauge }
  | { kind: "dropdown"; key: string; prefix: string; label: string; short: string; icon: typeof PackageCheck; children: typeof PENERIMAAN_ITEMS };

const NAV: NavEntry[] = [
  { kind: "link", href: "/", label: "Monitoring", short: "Monitor", icon: Gauge },
  { kind: "link", href: "/spprb", label: "Input SPPrB", short: "SPPrB", icon: FilePlus2 },
  { kind: "link", href: "/produksi", label: "Produksi P2 dan BA", short: "P2 & BA", icon: Factory },
  { kind: "link", href: "/distribusi", label: "Distribusi & Rit", short: "Distribusi", icon: Truck },
  { kind: "link", href: "/koran", label: "KORAN", short: "KORAN", icon: ClipboardList },
  { kind: "dropdown", key: "penerimaan", prefix: "/penerimaan", label: "PENDATANGAN & PENERIMAAN", short: "Penerimaan", icon: PackageCheck, children: PENERIMAAN_ITEMS },
  { kind: "link", href: "/integrasi", label: "Integrasi & Export", short: "Integrasi", icon: FileSpreadsheet },
];

export const MODES: Record<DemoMode, { label: string; short: string; icon: typeof Layers; home: string; allowed: string[]; primary: string[]; desc: string }> = {
  full: { label: "Semua Modul (Full System)", short: "Semua Modul", icon: Layers, home: "/", allowed: ["/", "/spprb", "/produksi", "/distribusi", "/koran", "/penerimaan", "/integrasi"], primary: [], desc: "Seluruh modul terbuka." },
  p2: { label: "Lapangan: Operator P-2 (Mobile View)", short: "Operator P-2", icon: Smartphone, home: "/produksi", allowed: ["/spprb", "/produksi", "/", "/penerimaan"], primary: ["/produksi"], desc: "KKR / Koord. Jalur: input Form P-2 dari ponsel." },
  dist: { label: "Lapangan: Tim Distribusi", short: "Tim Distribusi", icon: Users, home: "/distribusi", allowed: ["/distribusi", "/koran", "/", "/penerimaan"], primary: ["/distribusi"], desc: "Input ritase & cek stock aktif / titipan." },
  exec: { label: "Eksekutif: Manajer & ADPROD", short: "Eksekutif", icon: Eye, home: "/", allowed: ["/", "/spprb", "/koran", "/integrasi", "/produksi", "/penerimaan"], primary: ["/", "/integrasi"], desc: "Monitoring, persetujuan P-2, ekspor & integrasi." },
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
  const [penerimaanOpen, setPenerimaanOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const hoverTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  React.useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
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
  const phone = mode === "p2";
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const mobileItems = mode === "full"
    ? NAV
    : NAV.filter((i) => m.allowed.includes(i.kind === "link" ? i.href : i.prefix));

  const openSidebarDropdown = () => {
    if (!isFinePointer()) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setPenerimaanOpen(true);
  };

  const closeSidebarDropdown = () => {
    if (!isFinePointer()) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setPenerimaanOpen(false), 150);
  };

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
          <Link href="/" prefetch={true} className="flex min-w-0 items-center gap-3">
            <BrandLogo size="md" />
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
              <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white" title={AUTH_USER.name}>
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
        {/* sidebar */}
        {!phone ? (
          <aside className="no-print sticky top-14 z-20 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 flex-col bg-navy px-3 py-4 md:flex">
            <nav className="flex flex-1 flex-col gap-1">
              {NAV.map((it) => {
                if (it.kind === "dropdown") {
                  const allowed = m.allowed.includes(it.prefix);
                  const active = pathname.startsWith(it.prefix);
                  const Icon = it.icon;
                  const open = penerimaanOpen || active;
                  return (
                    <div
                      key={it.key}
                      className="relative"
                      onMouseEnter={openSidebarDropdown}
                      onMouseLeave={closeSidebarDropdown}
                    >
                      <button
                        type="button"
                        disabled={!allowed}
                        onClick={() => setPenerimaanOpen((o) => !o)}
                        className={cn(
                          "group flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-[13px] font-semibold transition-colors",
                          active
                            ? "bg-white/12 text-white"
                            : allowed
                              ? "text-slate-300 hover:bg-white/5 hover:text-white"
                              : "cursor-not-allowed text-slate-500",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 text-[12px] leading-tight tracking-wide">{it.label}</span>
                        {!allowed ? (
                          <Lock className="size-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")} />
                        )}
                      </button>

                      {/* Translucent Floating/Inline Dropdown Panel */}
                      {allowed && penerimaanOpen ? (
                        <div className="mt-1 overflow-hidden rounded-lg border border-white/25 bg-white/85 p-1.5 shadow-xl backdrop-blur-md slide-up">
                          {it.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const subActive = pathname === sub.href;
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                prefetch={true}
                                target={subActive ? undefined : "_blank"}
                                rel={subActive ? undefined : "noopener noreferrer"}
                                onClick={() => setPenerimaanOpen(false)}
                                className={cn(
                                  "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors",
                                  subActive
                                    ? "bg-wika text-white shadow-sm"
                                    : "text-navy hover:bg-wika-soft/90 hover:text-wika-dark",
                                )}
                              >
                                <SubIcon className="size-3.5 shrink-0" />
                                <span className="flex-1">{sub.label}</span>
                                {!subActive ? <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" /> : null}
                              </Link>
                            );
                          })}
                        </div>
                      ) : allowed && active ? (
                        <div className="mt-1 space-y-0.5 pl-4">
                          {it.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const subActive = pathname === sub.href;
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                prefetch={true}
                                target={subActive ? undefined : "_blank"}
                                rel={subActive ? undefined : "noopener noreferrer"}
                                className={cn(
                                  "group flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors",
                                  subActive ? "bg-wika text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                                )}
                              >
                                <SubIcon className="size-3.5 shrink-0" />
                                <span className="flex-1">{sub.label}</span>
                                {!subActive ? <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" /> : null}
                              </Link>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                }

                const allowed = m.allowed.includes(it.href);
                const primary = m.primary.includes(it.href);
                const current = pathname === it.href;
                const Icon = it.icon;
                const cls = cn(
                  "group flex items-center gap-2.5 rounded-md px-3 py-2.5 text-[13px] font-semibold transition-colors",
                  isActive(it.href) ? "bg-white/12 text-white" : allowed ? "text-slate-300 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-slate-500",
                );
                const inner = (
                  <>
                    <Icon className={cn("size-4 shrink-0", primary && "text-sky-300")} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {!allowed ? (
                      <Lock className="size-3.5" />
                    ) : (
                      <>
                        {primary ? <span className="size-1.5 rounded-full bg-sky-300" /> : null}
                        {!current ? <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" /> : null}
                      </>
                    )}
                  </>
                );
                return allowed ? (
                  <Link
                    key={it.href}
                    href={it.href}
                    prefetch={true}
                    target={current ? undefined : "_blank"}
                    rel={current ? undefined : "noopener noreferrer"}
                    className={cls}
                    aria-current={isActive(it.href) ? "page" : undefined}
                  >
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

      {/* Mobile Penerimaan Translucent Sheet */}
      {mobileMenuOpen ? (
        <div className="no-print fixed inset-x-3 bottom-16 z-40 rounded-xl border border-slate-200/80 bg-white/85 p-2 shadow-2xl backdrop-blur-md slide-up md:hidden">
          <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-muted">Pendatangan &amp; Penerimaan</div>
          <div className="grid grid-cols-3 gap-1.5">
            {PENERIMAAN_ITEMS.map((sub) => {
              const SubIcon = sub.icon;
              const subActive = pathname === sub.href;
              return (
                <Link
                  key={sub.href}
                  href={sub.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-semibold",
                    subActive ? "border-wika bg-wika text-white" : "border-line bg-white/70 text-navy",
                  )}
                >
                  <SubIcon className="size-4" />
                  <span>{sub.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* mobile bottom nav */}
      <nav
        className={cn("no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]", !phone && "md:hidden", phone && "mx-auto max-w-[480px]")}
        aria-label="Navigasi utama"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}>
          {mobileItems.map((it) => {
            const Icon = it.icon;
            if (it.kind === "dropdown") {
              const active = pathname.startsWith(it.prefix);
              return (
                <li key={it.key}>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((o) => !o)}
                    className={cn("flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold", active || mobileMenuOpen ? "text-wika" : "text-muted")}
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
    </div>
  );
}
