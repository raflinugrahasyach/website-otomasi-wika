"use client";
import * as React from "react";
import Link from "next/link";
import {
  ArrowDownCircle, ArrowRight, ArrowUpCircle, Boxes, ClipboardList, ExternalLink, Factory, FilePlus2, FileSpreadsheet, Fuel, Gauge, PackageCheck, Truck, Wrench,
} from "lucide-react";
import { useData } from "@/components/providers/data-provider";

const MATERIAL_STRATEGIS_URL = "https://material-strategis-wika-pasuruan.vercel.app/";

const DIRECT_MODULES = [
  {
    href: "/spprb",
    title: "Input SPPrB",
    desc: "Registrasi pesanan baru SPPrB & klasifikasi produk otomatis.",
    icon: FilePlus2,
    accent: "bg-wika text-white",
    tag: "Pesanan Baru",
  },
  {
    href: "/produksi",
    title: "Produksi P2 dan BA",
    desc: "Input laporan harian jalur produksi P-2, validasi & cetak form.",
    icon: Factory,
    accent: "bg-wika-dark text-white",
    tag: "Lapangan",
  },
  {
    href: "/distribusi",
    title: "Distribusi & Rit",
    desc: "Pencatatan ritase truk keluar & pemotongan stok aktif yard.",
    icon: Truck,
    accent: "bg-ok text-white",
    tag: "Logistik",
  },
  {
    href: "/koran",
    title: "KORAN",
    desc: "Monitoring seluruh pesanan aktif, sisa produksi & stock titipan (BAT).",
    icon: ClipboardList,
    accent: "bg-amber-600 text-white",
    tag: "ADPROD",
  },
  {
    href: "/integrasi",
    title: "Integrasi & Export",
    desc: "Sinkronisasi Google Sheets, upload Excel & unduh laporan.",
    icon: FileSpreadsheet,
    accent: "bg-slate-800 text-white",
    tag: "Cloud & Excel",
  },
] as const;

const PENERIMAAN_LINKS = [
  { href: "/penerimaan/material/pendatangan", label: "Material — Pendatangan", desc: "Catat barang datang, Total Rp & Harga Satuan", icon: ArrowDownCircle },
  { href: "/penerimaan/material/pemakaian", label: "Material — Pemakaian / Hari", desc: "Catat konsumsi harian material per jalur", icon: ArrowUpCircle },
  { href: "/penerimaan/suku-cadang", label: "Suku Cadang", desc: "Sparepart mesin, cetakan & peralatan jalur", icon: Wrench },
  { href: "/penerimaan/bbm", label: "BBM", desc: "Solar industri, oli & pelumas operasional", icon: Fuel },
] as const;

export default function PortalHomePage() {
  const { sheetsUrl } = useData();

  return (
    <div className="mx-auto max-w-6xl py-4 md:py-8">
      {/* Header Portal */}
      <div className="mb-8 text-center">
        <span className="num inline-flex items-center gap-2 rounded-full border border-wika/30 bg-wika-soft px-3.5 py-1 text-[11px] font-bold tracking-wider text-wika-dark">
          PCP - PSR - PEP • PLANT 2F PASURUAN
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
          Portal Sistem Otomasi Produksi &amp; Distribusi
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Pilih modul operasional di bawah ini untuk memulai pekerjaan
        </p>
      </div>

      {/* Grid Kartu Menu Utama */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Kartu 1: Monitoring (3 Akses Cepat) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md transition-all duration-200 hover:border-[#0077C8] hover:bg-white hover:shadow-lg">
          <div>
            <div className="flex items-start justify-between gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-navy text-white">
                <Gauge className="size-5" />
              </span>
              <span className="num rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Monitoring
              </span>
            </div>
            <h2 className="mt-3.5 text-base font-extrabold text-navy">Monitoring</h2>
            <p className="mt-1 text-xs text-muted">Akses cepat dashboard produksi harian, produk jadi &amp; material strategis.</p>
          </div>
          <div className="mt-3.5 space-y-1.5">
            <Link
              href="/monitoring"
              prefetch={true}
              className="group flex items-center justify-between rounded-lg border border-wika/30 bg-wika-soft/70 px-3 py-2 text-xs font-bold text-wika-dark transition-colors hover:bg-wika hover:text-white"
            >
              <span>Produksi Harian (Dashboard)</span>
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href={sheetsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-line bg-slate-50/80 px-3 py-2 text-xs font-semibold text-navy transition-colors hover:border-ok hover:bg-ok-soft hover:text-ok"
            >
              <span>Produk Jadi (SMS)</span>
              <ExternalLink className="size-3.5 shrink-0 opacity-70" />
            </a>
            <a
              href={MATERIAL_STRATEGIS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-line bg-slate-50/80 px-3 py-2 text-xs font-semibold text-navy transition-colors hover:border-wika hover:bg-wika-soft hover:text-wika-dark"
            >
              <span>Material Strategis (Website)</span>
              <ExternalLink className="size-3.5 shrink-0 opacity-70" />
            </a>
          </div>
        </div>

        {/* Kartu 2-6: Modul Langsung */}
        {DIRECT_MODULES.map((m) => {
          const Icon = m.icon;
          return (
            <Link
              key={m.href}
              href={m.href}
              prefetch={true}
              className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0077C8] hover:bg-white hover:shadow-lg"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-lg ${m.accent}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="num rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {m.tag}
                  </span>
                </div>
                <h2 className="mt-4 text-base font-extrabold text-navy group-hover:text-wika">
                  {m.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {m.desc}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-wika">
                <span>Buka Modul</span>
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Kartu 7: Pendatangan & Penerimaan (4 Akses Langsung) */}
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur-md">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-wika-soft text-wika">
              <PackageCheck className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-navy">Pendatangan &amp; Penerimaan</h2>
              <p className="text-xs text-muted">
                Input pendatangan, pemakaian harian, saldo akhir &amp; sinkronisasi otomatis Material Strategis.
              </p>
            </div>
          </div>
          <span className="num inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            <Boxes className="size-3" /> Gudang &amp; MATGIS
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PENERIMAAN_LINKS.map((sub) => {
            const SubIcon = sub.icon;
            return (
              <Link
                key={sub.href}
                href={sub.href}
                prefetch={true}
                className="group flex items-center justify-between gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 transition-all hover:border-[#0077C8] hover:bg-wika-soft/50 hover:shadow-sm"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white text-wika shadow-xs">
                    <SubIcon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-navy group-hover:text-wika-dark">{sub.label}</div>
                    <div className="truncate text-[10px] text-muted">{sub.desc}</div>
                  </div>
                </div>
                <ArrowRight className="size-3.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-wika" />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
