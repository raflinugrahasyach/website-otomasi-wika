"use client";
import * as React from "react";
import { CalendarDays } from "lucide-react";
import { getWikaWeek, getWikaWeeksForYear, SUPPORTED_WIKA_YEARS } from "@/lib/wika-calendar";
import { cn } from "@/lib/cn";

export interface WikaWeekPickerProps {
  year: number;
  weekNumber: number;
  selectedDate: string | "ALL"; // ISO YYYY-MM-DD or "ALL" (all days in week)
  onChangeYear: (year: number) => void;
  onChangeWeek: (weekNumber: number) => void;
  onSelectDate: (isoOrAll: string | "ALL") => void;
  countsByDate?: Map<string, number>;
  weeksWithData?: Set<string>; // key `${year}-${weekNumber}`
  allDaysLabel?: string;
  showAllDaysOption?: boolean;
  rightSlot?: React.ReactNode;
}

export function WikaWeekPicker({
  year,
  weekNumber,
  selectedDate,
  onChangeYear,
  onChangeWeek,
  onSelectDate,
  countsByDate,
  weeksWithData,
  allDaysLabel = "Semua Hari (1 Minggu)",
  showAllDaysOption = true,
  rightSlot,
}: WikaWeekPickerProps) {
  const weeks = React.useMemo(() => getWikaWeeksForYear(year), [year]);
  const activeWeek = React.useMemo(() => getWikaWeek(year, weekNumber), [year, weekNumber]);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200/90 bg-white/85 p-3 shadow-xs backdrop-blur-md">
      {/* Row 1: Year + Week (MG 1-48) Dropdowns + optional right summary */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy">
            <CalendarDays className="size-4 text-wika" />
            Kalender WIKA:
          </span>
          <select
            aria-label="Pilih tahun operasional"
            value={year}
            onChange={(e) => onChangeYear(Number(e.target.value))}
            className="focus-ring num min-h-[38px] rounded-lg border border-slate-200 bg-white/90 px-2.5 text-xs font-bold text-navy backdrop-blur-sm"
          >
            {SUPPORTED_WIKA_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select
            aria-label="Pilih minggu operasional (1-48)"
            value={weekNumber}
            onChange={(e) => onChangeWeek(Number(e.target.value))}
            className="focus-ring num min-h-[38px] max-w-full rounded-lg border border-slate-200 bg-white/90 px-2.5 text-xs font-semibold text-navy backdrop-blur-sm"
          >
            {weeks.map((w) => {
              const has = weeksWithData?.has(`${w.year}-${w.weekNumber}`);
              return (
                <option key={w.weekNumber} value={w.weekNumber}>
                  {w.label}{has ? " • Ada Data" : ""}
                </option>
              );
            })}
          </select>
        </div>
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>

      {/* Row 2: Auto-generated Day Boxes for the chosen week */}
      <div className="flex flex-wrap items-center gap-1.5">
        {showAllDaysOption ? (
          <button
            type="button"
            onClick={() => onSelectDate("ALL")}
            className={cn(
              "focus-ring flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors",
              selectedDate === "ALL"
                ? "border-navy bg-navy text-white shadow-xs"
                : "border-line bg-slate-50 text-navy hover:border-wika/50 hover:bg-wika-soft/50",
            )}
          >
            <span>{allDaysLabel}</span>
          </button>
        ) : null}

        {activeWeek.dates.map((d) => {
          const active = selectedDate === d.iso;
          const cnt = countsByDate?.get(d.iso) ?? 0;
          return (
            <button
              key={d.iso}
              type="button"
              onClick={() => onSelectDate(d.iso)}
              title={`${d.dayFull}, ${d.dateNum} ${d.monthShort} ${d.iso.slice(0, 4)}`}
              className={cn(
                "focus-ring relative flex min-h-[44px] min-w-[74px] flex-col items-center justify-center rounded-lg border px-2.5 py-1 text-xs transition-all",
                active
                  ? "border-wika bg-wika text-white shadow-xs"
                  : "border-line bg-surface text-ink hover:border-wika/50 hover:bg-wika-soft/50",
              )}
            >
              <span className="flex items-center gap-1 font-bold leading-tight">
                <span>{d.dayShort}</span>
                {cnt > 0 ? (
                  <span
                    className={cn(
                      "num rounded-full px-1.5 text-[10px] font-bold leading-4",
                      active ? "bg-white/25 text-white" : "bg-ok-soft text-ok",
                    )}
                  >
                    {cnt}
                  </span>
                ) : null}
              </span>
              <span className={cn("num text-[11px] leading-tight", active ? "text-sky-100" : "text-muted")}>
                {d.dateNum} {d.monthShort}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
