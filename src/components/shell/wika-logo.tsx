import { cn } from "@/lib/cn";

/** Recreated WIKA BETON lockup: tilted "WIKA" capsule + red transformation dot + BETON wordmark (O as ring). */
export function WikaLogo({ className, dark = false }: { className?: string; dark?: boolean }) {
  const ink = dark ? "#FFFFFF" : "#0B1F3A";
  return (
    <svg viewBox="0 0 236 44" className={cn("h-8 w-auto", className)} role="img" aria-label="WIKA BETON" xmlns="http://www.w3.org/2000/svg">
      {/* WIKA mark */}
      <g transform="skewX(-10) translate(8 0)">
        <rect x="2" y="4" width="92" height="34" rx="9" fill="none" stroke="#0077C8" strokeWidth="3" />
        <rect x="2" y="30" width="92" height="3" fill="#0077C8" opacity="0" />
        <text x="12" y="31" fontFamily="'Plus Jakarta Sans', Arial, sans-serif" fontWeight="900" fontSize="25" letterSpacing="0.5" fill="#0077C8">
          WiKA
        </text>
      </g>
      <circle cx="102" cy="9" r="4.2" fill="#D9232E" />
      {/* twin lines */}
      <rect x="112" y="14" width="3" height="16" rx="1.5" fill="#0077C8" />
      <rect x="118" y="14" width="3" height="16" rx="1.5" fill="#0077C8" />
      {/* BETON */}
      <text x="128" y="31" fontFamily="'Plus Jakarta Sans', Arial, sans-serif" fontWeight="800" fontSize="23" letterSpacing="2.2" fill={ink}>
        BET
      </text>
      <circle cx="205" cy="22.5" r="9.2" fill="none" stroke={ink} strokeWidth="3.4" />
      <circle cx="205" cy="22.5" r="2.6" fill="#D9232E" />
      <text x="217" y="31" fontFamily="'Plus Jakarta Sans', Arial, sans-serif" fontWeight="800" fontSize="23" letterSpacing="0" fill={ink}>
        N
      </text>
    </svg>
  );
}
