"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

/* ---------------- Shared Pointer Media Helper ---------------- */
function isFinePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: fine)").matches;
}

/* ---------------- Button ---------------- */
const buttonVariants = cva(
  "focus-ring inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 touch-target",
  {
    variants: {
      variant: {
        primary: "bg-wika text-white hover:bg-wika-dark",
        navy: "bg-navy text-white hover:bg-navy-2",
        outline: "border border-line bg-surface text-ink hover:bg-hover",
        ghost: "text-ink hover:bg-hover",
        success: "bg-ok text-white hover:bg-emerald-700",
        danger: "bg-alert text-white hover:bg-red-700",
        soft: "bg-wika-soft text-wika-dark hover:bg-sky-100",
      },
      size: { sm: "h-8 px-3 text-xs", md: "h-10 px-4", lg: "h-11 px-5", icon: "h-9 w-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";

/* ---------------- Badge ---------------- */
const badgeVariants = cva("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-slate-100 text-slate-700",
      blue: "bg-wika-soft text-wika-dark",
      green: "bg-ok-soft text-ok",
      amber: "bg-warn-soft text-warn",
      red: "bg-alert-soft text-alert",
      navy: "bg-navy text-white",
      outline: "border border-line text-muted bg-surface",
    },
  },
  defaultVariants: { tone: "neutral" },
});
export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/* ---------------- Card ---------------- */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)} {...props} />;
}
export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-between gap-3 border-b border-line px-4 py-3", className)} {...props} />;
}
export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-sm font-bold text-navy", className)} {...props} />;
}
export function CardBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4", className)} {...props} />;
}

/* ---------------- Inputs ---------------- */
const fieldBase =
  "focus-ring w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-slate-400 min-h-[44px] md:min-h-10 disabled:bg-slate-50 disabled:text-slate-400";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(fieldBase, className)} {...props} />
));
Input.displayName = "Input";
export const NumInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} type="number" inputMode="numeric" min={0} className={cn(fieldBase, "num text-right", className)} {...props} />
));
NumInput.displayName = "NumInput";
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(fieldBase, "appearance-none pr-8", className)} {...props}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
  </div>
));
Select.displayName = "Select";
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(fieldBase, "py-2", className)} {...props} />
));
Textarea.displayName = "Textarea";

export function Field({ label, hint, children, className }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-muted">{hint}</span> : null}
    </label>
  );
}

/* ---------------- Switch ---------------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn("focus-ring relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", checked ? "bg-ok" : "bg-slate-300")}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white transition-transform", checked ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}

/* ---------------- Segmented / Tabs ---------------- */
export function Segmented<T extends string>({ value, onChange, options, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; className?: string;
}) {
  return (
    <div className={cn("inline-flex max-w-full overflow-x-auto rounded-md border border-line bg-slate-100 p-0.5", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn(
            "focus-ring touch-target inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors",
            value === o.value ? "bg-surface text-navy shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
          {o.count !== undefined ? <span className="num rounded bg-slate-200/70 px-1 text-[10px] text-slate-600">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Dialog (Translucent Glassmorphic Modal) ---------------- */
export function Dialog({ open, onOpenChange, title, description, children, className, footer }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string; footer?: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="no-print fixed inset-0 z-50 bg-navy/45 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className={cn(
            "print-area fixed left-1/2 top-1/2 z-50 flex max-h-[92vh] w-[calc(100vw-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-white/70 bg-white/90 shadow-2xl backdrop-blur-xl slide-up",
            className,
          )}
        >
          <div className="no-print flex items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3">
            <div>
              <DialogPrimitive.Title className="text-base font-bold text-navy">{title}</DialogPrimitive.Title>
              {description ? <DialogPrimitive.Description className="mt-0.5 text-xs text-muted">{description}</DialogPrimitive.Description> : <DialogPrimitive.Description className="sr-only">{String(title)}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="focus-ring rounded p-1.5 text-muted hover:bg-hover" aria-label="Tutup">
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
          {footer ? <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 px-4 py-3">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ---------------- Hover-to-Open & Searchable Translucent Combobox ---------------- */
export interface ComboOption {
  value: string;
  label: string;
  sub?: string;
  right?: React.ReactNode;
  search?: string;
}

export interface HoverComboboxProps {
  options: ComboOption[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  emptyText?: string;
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
  hoverToOpen?: boolean;
  compact?: boolean;
  clearable?: boolean;
}

export function HoverCombobox({
  options,
  value,
  onChange,
  placeholder = "Pilih…",
  emptyText = "Tidak ada hasil",
  className,
  menuClassName,
  disabled,
  hoverToOpen = true,
  compact = false,
  clearable = false,
}: HoverComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const ref = React.useRef<HTMLDivElement>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = React.useMemo(() => options.find((o) => o.value === value), [options, value]);

  const clearTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  React.useEffect(() => {
    return () => clearTimer();
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const handleMouseEnter = () => {
    if (disabled || !hoverToOpen || !isFinePointer()) return;
    clearTimer();
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (!hoverToOpen || !isFinePointer()) return;
    clearTimer();
    closeTimer.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  const filtered = React.useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? options.filter((o) => (o.search ?? `${o.label} ${o.sub ?? ""}`).toLowerCase().includes(t)) : options;
    return list.slice(0, 80);
  }, [options, q]);

  return (
    <div
      ref={ref}
      className={cn("relative", className)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            clearTimer();
            setOpen((o) => !o);
            setQ("");
          }}
          className={cn(
            fieldBase,
            compact ? "min-h-9 h-9 px-2.5 text-xs" : "",
            "flex items-center justify-between gap-1.5 text-left",
            clearable && selected && "pr-8",
            !selected && "text-slate-400",
          )}
        >
          <span className="min-w-0 flex-1 truncate">{selected ? selected.label : placeholder}</span>
          <ChevronDown className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-180")} />
        </button>
        {clearable && selected && !disabled ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
              setQ("");
            }}
            className="absolute right-6 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-ink"
            aria-label="Hapus pilihan"
          >
            <X className="size-3" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          className={cn(
            "absolute left-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-slate-200/80 bg-white/85 shadow-xl backdrop-blur-md slide-up min-w-[min(90vw,21rem)]",
            menuClassName,
          )}
        >
          <div className="flex items-center gap-2 border-b border-slate-200/75 bg-white/60 px-3">
            <Search className="size-3.5 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari…"
              className="h-9 w-full bg-transparent text-xs outline-none placeholder:text-slate-400 md:text-sm"
            />
          </div>
          <ul className="max-h-64 overflow-auto py-1" role="listbox">
            {filtered.length === 0 ? <li className="px-3 py-3 text-xs text-muted">{emptyText}</li> : null}
            {filtered.map((o) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                    setQ("");
                  }}
                  className={cn(
                    "flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-wika-soft/75",
                    o.value === value && "bg-wika-soft/50",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink md:text-sm">{o.label}</span>
                    {o.sub ? <span className="block truncate text-[11px] text-muted">{o.sub}</span> : null}
                  </span>
                  {o.right}
                  {o.value === value ? <Check className="mt-0.5 size-4 shrink-0 text-wika" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Standard Combobox now uses the upgraded translucent HoverCombobox by default. */
export function Combobox(props: HoverComboboxProps) {
  return <HoverCombobox {...props} />;
}

/* ---------------- Hover-to-Open Simple Dropdown (Translucent) ---------------- */
export interface DropdownOption {
  value: string;
  label: string;
  sub?: string;
}

export function HoverDropdown({
  options,
  value,
  onChange,
  placeholder = "Pilih…",
  className,
  menuClassName,
  disabled,
  compact = false,
}: {
  options: DropdownOption[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = options.find((o) => o.value === value);

  const clearTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  React.useEffect(() => () => clearTimer(), []);

  React.useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  return (
    <div
      ref={ref}
      className={cn("relative", className)}
      onMouseEnter={() => {
        if (disabled || !isFinePointer()) return;
        clearTimer();
        setOpen(true);
      }}
      onMouseLeave={() => {
        if (!isFinePointer()) return;
        clearTimer();
        closeTimer.current = setTimeout(() => setOpen(false), 150);
      }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          clearTimer();
          setOpen((o) => !o);
        }}
        className={cn(
          fieldBase,
          compact ? "min-h-9 h-9 px-2.5 text-xs" : "",
          "flex items-center justify-between gap-2 text-left font-medium",
          !selected && "text-slate-400",
        )}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open ? (
        <div
          className={cn(
            "absolute left-0 right-0 top-full z-50 mt-1 min-w-[10rem] overflow-hidden rounded-lg border border-slate-200/80 bg-white/85 py-1 shadow-xl backdrop-blur-md slide-up",
            menuClassName,
          )}
        >
          <ul className="max-h-60 overflow-auto" role="listbox">
            {options.map((o) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-wika-soft/75 md:text-sm",
                    o.value === value ? "bg-wika-soft/60 font-semibold text-navy" : "text-ink",
                  )}
                >
                  <span className="truncate">
                    {o.label}
                    {o.sub ? <span className="ml-1.5 text-[11px] font-normal text-muted">{o.sub}</span> : null}
                  </span>
                  {o.value === value ? <Check className="size-3.5 shrink-0 text-wika" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Misc ---------------- */
export function ProgressBar({ value, tone = "blue", className }: { value: number; tone?: "blue" | "green" | "amber" | "red"; className?: string }) {
  const v = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const color = { blue: "bg-wika", green: "bg-ok", amber: "bg-warn", red: "bg-alert" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${v}%` }} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-navy md:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ icon, title, hint }: { icon?: React.ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-10 text-center">
      {icon ? <div className="mb-1 text-slate-300">{icon}</div> : null}
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
