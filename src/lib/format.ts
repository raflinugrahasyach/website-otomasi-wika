/** Indonesian number / date formatting. Every function is null-safe and never returns NaN. */
const nfInt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const safe = (n: number | null | undefined): number => (typeof n === "number" && Number.isFinite(n) ? n : 0);

/** 1250 -> "1.250" */
export const fmtNum = (n: number | null | undefined) => nfInt.format(safe(n));
/** shows "–" for zero – used inside dense tables */
export const fmtNumDash = (n: number | null | undefined) => (safe(n) === 0 ? "–" : nfInt.format(safe(n)));
/** 85.4 -> "85,4%" */
export const fmtPct = (n: number | null | undefined) => `${nf1.format(safe(n))}%`;
/** 145000000 -> "Rp 145.000.000" */
export const fmtRp = (n: number | null | undefined) => `Rp ${nfInt.format(safe(n))}`;
export const fmtDec = (n: number | null | undefined) => nf2.format(safe(n));
export const fmtSigned = (n: number) => (n > 0 ? `+${nfInt.format(n)}` : nfInt.format(n));

export const safeDiv = (a: number, b: number) => (b > 0 && Number.isFinite(a / b) ? a / b : 0);

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}
export function toYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toYmd(d);
}
export function diffDays(a: string, b: string): number {
  return Math.round((parseYmd(a).getTime() - parseYmd(b).getTime()) / 86400000);
}
export const dayName = (s: string) => DAYS[parseYmd(s).getUTCDay()];
export const dayShort = (s: string) => DAYS_SHORT[parseYmd(s).getUTCDay()];
/** "20 Nov 2026" */
export function fmtDate(s: string | null | undefined): string {
  if (!s) return "–";
  const d = parseYmd(s);
  if (isNaN(d.getTime())) return "–";
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "20-11-2026" */
export function fmtDateNumeric(s: string): string {
  const d = parseYmd(s);
  return `${String(d.getUTCDate()).padStart(2, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${d.getUTCFullYear()}`;
}
/** "Kamis, 19 November 2026" */
export function fmtDateLong(s: string): string {
  const d = parseYmd(s);
  return `${dayName(s)}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export const monthName = (s: string) => MONTHS[parseYmd(s).getUTCMonth()];
export const dayMonthShort = (s: string) => {
  const d = parseYmd(s);
  return `${dayShort(s)} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};
