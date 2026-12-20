/**
 * Official WIKA Beton PPB Pasuruan 48-Week Operational Calendar (Kalender Kerja 2026 / 2027+).
 * Every year has 48 weeks (4 weeks per month, M = 0..11):
 *   - Week 1 (MG = M*4 + 1): 26th of previous month .. 2nd of month M
 *   - Week 2 (MG = M*4 + 2): 3rd .. 10th of month M
 *   - Week 3 (MG = M*4 + 3): 11th .. 18th of month M
 *   - Week 4 (MG = M*4 + 4): 19th .. 25th of month M
 */

const MONTHS_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
] as const;

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
] as const;

const DAYS_FULL = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;

export const SUPPORTED_WIKA_YEARS = [2026, 2027] as const;

export interface WikaDay {
  iso: string;
  dayShort: string;
  dayFull: string;
  dateNum: number;
  monthShort: string;
}

export interface WikaWeek {
  weekNumber: number; // 1..48
  year: number;
  monthIndex: number; // 0..11
  monthName: string;
  monthShort: string;
  startIso: string;
  endIso: string;
  label: string;
  dates: WikaDay[];
}

function toIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildRange(startUtc: Date, endUtc: Date): WikaDay[] {
  const out: WikaDay[] = [];
  const cur = new Date(startUtc.getTime());
  while (cur.getTime() <= endUtc.getTime()) {
    const dow = cur.getUTCDay();
    out.push({
      iso: toIso(cur),
      dayShort: DAYS_SHORT[dow],
      dayFull: DAYS_FULL[dow],
      dateNum: cur.getUTCDate(),
      monthShort: MONTHS_SHORT[cur.getUTCMonth()],
    });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

const yearCache = new Map<number, WikaWeek[]>();

export function getWikaWeeksForYear(year: number): WikaWeek[] {
  const cached = yearCache.get(year);
  if (cached) return cached;

  const weeks: WikaWeek[] = [];
  for (let m = 0; m < 12; m++) {
    const monthName = MONTHS_FULL[m];
    const monthShort = MONTHS_SHORT[m];
    const ranges: [Date, Date][] = [
      // Week 1: 26 prev month .. 2 current month
      [
        m === 0 ? new Date(Date.UTC(year - 1, 11, 26)) : new Date(Date.UTC(year, m - 1, 26)),
        new Date(Date.UTC(year, m, 2)),
      ],
      // Week 2: 3..10
      [new Date(Date.UTC(year, m, 3)), new Date(Date.UTC(year, m, 10))],
      // Week 3: 11..18
      [new Date(Date.UTC(year, m, 11)), new Date(Date.UTC(year, m, 18))],
      // Week 4: 19..25
      [new Date(Date.UTC(year, m, 19)), new Date(Date.UTC(year, m, 25))],
    ];

    ranges.forEach(([s, e], idx) => {
      const weekNumber = m * 4 + idx + 1;
      const dates = buildRange(s, e);
      const first = dates[0];
      const last = dates[dates.length - 1];
      const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
      const rangeText = sameMonth
        ? `${first.dateNum}–${last.dateNum} ${last.monthShort} ${e.getUTCFullYear()}`
        : `${first.dateNum} ${first.monthShort}–${last.dateNum} ${last.monthShort} ${e.getUTCFullYear()}`;
      weeks.push({
        weekNumber,
        year,
        monthIndex: m,
        monthName,
        monthShort,
        startIso: first.iso,
        endIso: last.iso,
        label: `Minggu ${weekNumber} • ${monthShort} (${rangeText})`,
        dates,
      });
    });
  }

  yearCache.set(year, weeks);
  return weeks;
}

export function getWikaWeek(year: number, weekNumber: number): WikaWeek {
  const weeks = getWikaWeeksForYear(year);
  const clamped = Math.max(1, Math.min(48, Math.round(weekNumber)));
  return weeks[clamped - 1];
}

export function getWikaWeekForDate(isoDate: string): { year: number; weekNumber: number } {
  const parts = isoDate.split("-").map(Number);
  const y = parts[0] || 2026;
  const m = (parts[1] || 1) - 1; // 0..11
  const d = parts[2] || 1;

  if (d >= 26) {
    if (m === 11) return { year: y + 1, weekNumber: 1 };
    return { year: y, weekNumber: (m + 1) * 4 + 1 };
  }
  if (d <= 2) return { year: y, weekNumber: m * 4 + 1 };
  if (d <= 10) return { year: y, weekNumber: m * 4 + 2 };
  if (d <= 18) return { year: y, weekNumber: m * 4 + 3 };
  return { year: y, weekNumber: m * 4 + 4 };
}
