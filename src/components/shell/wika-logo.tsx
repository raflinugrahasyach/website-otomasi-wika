import { cn } from "@/lib/cn";

/** Official PT Wijaya Karya Beton Tbk logo (downloaded to /public/logo-wika-beton.png). */
export function WikaLogo({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo-wika-beton.png"
      alt="WIKA BETON"
      width={1536}
      height={361}
      className={cn("h-8 w-auto object-contain", dark && "brightness-0 invert", className)}
    />
  );
}
