"use client";
import * as React from "react";
import Link from "next/link";
import {
  ArrowDownCircle, ArrowUpCircle, BarChart3, Boxes, ClipboardList, ExternalLink, Factory, FilePlus2, FileSpreadsheet, Fuel, Gauge, Truck, Wrench,
} from "lucide-react";

const DASHBOARD_SMS_URL =
  "https://script.google.com/macros/s/AKfycbz124PhBI4gFmQ1cz3KcrwKjbyItSOMwf_UBVkzSwXpLG5MbwyN0MUNqiBEnnlT6Q/exec";
const MATERIAL_STRATEGIS_URL = "https://material-strategis-wika-pasuruan.vercel.app/";

interface ErpTile {
  href: string;
  title: string;
  sub: string;
  icon: typeof Gauge;
  badgeCls: string;
  external?: boolean;
}

const ERP_TILES: ErpTile[] = [
  { href: "/monitoring", title: "Produksi Harian", sub: "Dashboard analitik P-2", icon: Gauge, badgeCls: "bg-navy text-white" },
  { href: DASHBOARD_SMS_URL, title: "Dashboard SMS", sub: "Monitoring produk jadi", icon: BarChart3, badgeCls: "bg-emerald-600 text-white", external: true },
  { href: MATERIAL_STRATEGIS_URL, title: "Material Strategis", sub: "Website opname MATGIS", icon: Boxes, badgeCls: "bg-sky-600 text-white", external: true },
  { href: "/spprb", title: "Input SPPrB", sub: "Registrasi pesanan baru", icon: FilePlus2, badgeCls: "bg-wika text-white" },
  { href: "/produksi", title: "Produksi P2 dan BA", sub: "Laporan jalur & cetak P-2", icon: Factory, badgeCls: "bg-wika-dark text-white" },
  { href: "/distribusi", title: "Distribusi & Rit", sub: "Ritase truk & stok yard", icon: Truck, badgeCls: "bg-ok text-white" },
  { href: "/koran", title: "KORAN", sub: "Pesanan & stock titipan", icon: ClipboardList, badgeCls: "bg-amber-600 text-white" },
  { href: "/penerimaan/material/pendatangan", title: "Material (Pendatangan)", sub: "Barang masuk & Rp/HarSat", icon: ArrowDownCircle, badgeCls: "bg-teal-600 text-white" },
  { href: "/penerimaan/material/pemakaian", title: "Material (Pemakaian)", sub: "Konsumsi harian per jalur", icon: ArrowUpCircle, badgeCls: "bg-indigo-600 text-white" },
  { href: "/penerimaan/suku-cadang", title: "Suku Cadang", sub: "Stok sparepart & mesin", icon: Wrench, badgeCls: "bg-slate-700 text-white" },
  { href: "/penerimaan/bbm", title: "BBM", sub: "Solar industri & pelumas", icon: Fuel, badgeCls: "bg-orange-600 text-white" },
  { href: "/integrasi", title: "Integrasi & Export", sub: "Google Sheets & Excel", icon: FileSpreadsheet, badgeCls: "bg-slate-900 text-white" },
];

export default function PortalHomePage() {
  return (
    <div className="relative -mx-3 -mb-24 -mt-4 flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-100 via-sky-50/70 to-slate-200/80 px-4 py-10 md:-mx-6 md:-mb-10">
      {/* Subtle architectural dot-grid pattern */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] opacity-80"
        aria-hidden="true"
      />
      {/* Soft glowing accent orbs */}
      <div
        className="pointer-events-none absolute -left-24 -top-24 size-96 rounded-full bg-wika/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-24 size-96 rounded-full bg-sky-400/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/3 size-72 -translate-x-1/2 rounded-full bg-navy/5 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-4xl">
        {/* Compact ERP Portal Header */}
        <div className="mb-7 text-center">
          <span className="num inline-flex items-center rounded-full border border-wika/25 bg-white/80 px-3 py-1 text-[10px] font-bold tracking-widest text-wika-dark shadow-xs backdrop-blur-sm">
            PCP - PSR - PEP • PLANT 2F PASURUAN
          </span>
          <h1 className="mt-2.5 text-xl font-extrabold tracking-tight text-navy sm:text-2xl">
            Portal Sistem Otomasi Produksi &amp; Distribusi
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Pilih aplikasi modul di bawah ini untuk memulai pekerjaan
          </p>
        </div>

        {/* Compact ERP Tile Grid (4 cols desktop, 3 tablet, 2 mobile) */}
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
          {ERP_TILES.map((t) => {
            const Icon = t.icon;
            const inner = (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl shadow-xs transition-transform duration-200 group-hover:scale-105 ${t.badgeCls}`}>
                    <Icon className="size-5" />
                  </span>
                  {t.external ? (
                    <ExternalLink className="size-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-wika" />
                  ) : null}
                </div>
                <div className="mt-3">
                  <div className="truncate text-sm font-semibold text-navy group-hover:text-wika">
                    {t.title}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-500">
                    {t.sub}
                  </div>
                </div>
              </>
            );
            const cls =
              "group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white/80 p-4 shadow-xs backdrop-blur-md transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0077C8] hover:bg-white hover:shadow-md";

            return t.external ? (
              <a key={t.title} href={t.href} target="_blank" rel="noopener noreferrer" className={cls}>
                {inner}
              </a>
            ) : (
              <Link key={t.href} href={t.href} prefetch={true} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
