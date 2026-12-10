import { cn } from "@/lib/cn";

export interface BrandLogoProps {
  className?: string;
  dark?: boolean;
  showSubtitle?: boolean;
  size?: "sm" | "md" | "lg";
}

/**
 * Industrial corporate brand lockup: PCP - PSR - PEP (PLANT 2F • PASURUAN).
 * Exported as both BrandLogo and WikaLogo for backwards compatibility across imports.
 */
export function BrandLogo({ className, dark = false, showSubtitle = true, size = "md" }: BrandLogoProps) {
  const markSize = size === "lg" ? "size-11 rounded-lg" : size === "sm" ? "size-7 rounded-md" : "size-8 rounded-md";
  const titleSize = size === "lg" ? "text-xl tracking-[0.06em]" : size === "sm" ? "text-sm tracking-[0.04em]" : "text-[15px] tracking-[0.05em]";
  const subSize = size === "lg" ? "text-[10px]" : "text-[9px]";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      {/* Geometric industrial emblem */}
      <span
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden border shadow-sm",
          markSize,
          dark
            ? "border-sky-400/35 bg-gradient-to-br from-wika to-navy-2 text-white"
            : "border-navy/15 bg-gradient-to-br from-navy via-navy-2 to-wika text-white",
        )}
        aria-hidden="true"
      >
        <span className="absolute inset-x-0 bottom-0 h-1 bg-wika" />
        <span className="num text-[11px] font-black leading-none tracking-tighter">2F</span>
      </span>

      {/* Wordmark & Badge */}
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            "font-extrabold uppercase whitespace-nowrap",
            titleSize,
            dark ? "text-white" : "text-navy",
          )}
        >
          PCP <span className="text-wika">-</span> PSR <span className="text-wika">-</span> PEP
        </span>
        {showSubtitle ? (
          <span
            className={cn(
              "num mt-1 font-bold uppercase tracking-[0.14em] whitespace-nowrap",
              subSize,
              dark ? "text-sky-200/90" : "text-muted",
            )}
          >
            PLANT 2F • PASURUAN
          </span>
        ) : null}
      </div>
    </div>
  );
}

export const WikaLogo = BrandLogo;
