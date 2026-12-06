"use client";
import * as React from "react";
import { AlertCircle, Eye, EyeOff, Info, Lock, LogIn, User } from "lucide-react";
import { WikaLogo } from "@/components/shell/wika-logo";
import { Button, Card, CardBody, Field, Input } from "@/components/ui/ui";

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
        setError(json.error ?? "Email atau kata sandi tidak sesuai");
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <WikaLogo className="h-10" />
          <span className="num mt-3 inline-block rounded bg-navy px-2.5 py-1 text-[10px] font-bold tracking-wider text-white">
            PPB PASURUAN • PLANT 2F
          </span>
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-navy">
            Production &amp; Distribution Command Center
          </h1>
          <p className="mt-1 text-xs text-muted">
            Masuk untuk mengakses sistem otomasi produksi &amp; distribusi PT Wijaya Karya Beton Tbk.
          </p>
        </div>

        {/* Login Card */}
        <Card className="overflow-hidden border-line">
          <div className="h-1.5 w-full bg-gradient-to-r from-navy via-wika to-sky-400" />
          <CardBody className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error ? (
                <div role="alert" className="flex items-start gap-2 rounded-md border border-alert/30 bg-alert-soft px-3 py-2.5 text-xs font-semibold text-alert">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <Field label="Username / Email">
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin@wikapasuruan.co.id"
                    className="pl-9"
                    required
                  />
                </div>
              </Field>

              <Field label="Kata Sandi">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="pl-9 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="focus-ring absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                    aria-label={showPw ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <LogIn className="size-4" />
                {loading ? "Memverifikasi…" : "Masuk ke Command Center"}
              </Button>
            </form>

            {/* Testing Credentials Callout */}
            <div className="mt-5 rounded-md border border-wika/30 bg-wika-soft/70 px-3.5 py-2.5 text-xs text-wika-dark">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 size-4 shrink-0 text-wika" />
                <div>
                  <div className="font-bold text-navy">Akun Uji Coba (MVP Testing)</div>
                  <div className="num mt-0.5 text-[11px]">
                    Username: <b>admin</b> (atau <b>admin@wikapasuruan.co.id</b>)<br />
                    Password: <b>!WikaPasuruan123</b>
                  </div>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        <p className="text-center text-[11px] text-muted">
          PT Wijaya Karya Beton Tbk — Pabrik Produk Beton Pasuruan (Kode Pabrik: 2F)
        </p>
      </div>
    </div>
  );
}
