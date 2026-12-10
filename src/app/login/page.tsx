"use client";
import * as React from "react";
import { AlertCircle, Eye, EyeOff, Lock, LogIn, User } from "lucide-react";
import { BrandLogo } from "@/components/shell/wika-logo";
import { Button, Field, Input } from "@/components/ui/ui";

export default function LoginPage() {
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPw, setShowPw] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Username atau kata sandi tidak sesuai");
        setLoading(false);
        return;
      }
      window.location.href = "/";
    } catch {
      setError("Gagal terhubung ke server. Coba lagi.");
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-navy px-4 py-10 lg:justify-start lg:px-16 xl:px-24">
      {/* Full-bleed hero plant illustration (cropped cleanly at bottom 36px to hide external watermark strip) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/login-hero-plant.jpg"
          alt=""
          className="absolute inset-x-0 top-0 h-[calc(100%+36px)] w-full object-cover object-right"
        />
        {/* Subtle left-side contrast gradient & bottom mask */}
        <div className="absolute inset-0 bg-gradient-to-r from-navy/70 via-navy/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-navy/80 to-transparent" />
      </div>

      {/* Frosted-Glass Translucent Login Card */}
      <div className="relative z-10 w-full max-w-[430px] overflow-hidden rounded-2xl border border-white/60 bg-white/75 shadow-2xl backdrop-blur-xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-navy via-wika to-sky-400" />
        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <BrandLogo size="lg" />
            <p className="mt-3 text-sm font-semibold text-navy/90">
              Sistem Otomasi Produksi &amp; Distribusi
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Masuk untuk mengakses panel kendali produksi, distribusi, dan penerimaan material.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-alert/30 bg-alert-soft/90 px-3 py-2.5 text-xs font-semibold text-alert">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <Field label="Username / Email">
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                <Input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username / email"
                  className="border-white/70 bg-white/85 pl-9 shadow-sm"
                  required
                />
              </div>
            </Field>

            <Field label="Kata Sandi">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                <Input
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="border-white/70 bg-white/85 pl-9 pr-10 shadow-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="focus-ring absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-navy"
                  aria-label={showPw ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            <Button type="submit" className="mt-2 w-full shadow-md" size="lg" disabled={loading}>
              <LogIn className="size-4" />
              {loading ? "Memverifikasi…" : "Masuk ke Sistem"}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-300/60 pt-4 text-center text-[11px] font-medium text-slate-600">
            PCP - PSR - PEP • PLANT 2F PASURUAN
          </div>
        </div>
      </div>
    </div>
  );
}
