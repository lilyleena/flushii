"use client";
import { cn } from "@/lib/utils";
import { haptic } from "@/features/telegram/haptics";

export function Chip({
  active,
  children,
  onClick,
  className,
  ...rest
}: { active?: boolean; children: React.ReactNode; onClick?: () => void; className?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => { haptic.select(); onClick?.(); }}
      className={cn(
        "chunky-sm inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 font-display text-[15px] font-semibold transition-transform active:translate-y-[2px]",
        active ? "bg-pink text-plum" : "bg-card text-ink",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => { haptic.select(); onChange(!checked); }}
      className="flex min-h-14 w-full items-center justify-between gap-4 py-2 text-left"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      <span className={cn("relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors", checked ? "bg-pink" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-6 w-6 rounded-full border-2 border-ink bg-card transition-all", checked ? "left-[26px]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format, testId }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; testId?: string;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm font-bold">
        <span>{label}</span>
        <span className="font-pixel text-muted">{format ? format(value) : value}</span>
      </span>
      <input
        type="range"
        data-testid={testId}
        className="mt-0.5 w-full"
        min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="chunky-sm flex rounded-2xl bg-card p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          type="button"
          onClick={() => { haptic.select(); onChange(o.value); }}
          className={cn("h-10 flex-1 rounded-xl px-2 font-display text-sm font-semibold", o.value === value ? "bg-pink text-plum" : "text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ColorSwatches({ value, colors, onChange, label }: { value: string; colors: string[]; onChange: (c: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value.toLowerCase() === c.toLowerCase()}
          aria-label={`${label} ${c}`}
          onClick={() => { haptic.select(); onChange(c); }}
          className={cn("h-10 w-10 rounded-full border-2 border-ink transition-transform", value.toLowerCase() === c.toLowerCase() ? "scale-110 ring-4 ring-lavender" : "")}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

export const SWATCHES = ["#FFB8D2", "#FFE0EC", "#CDBBFF", "#BDE5FF", "#FFF6E9", "#FFFFFF", "#34243F", "#FF9EBF", "#FFD86B", "#8EE0A6", "#FFA45B"];

export function Avatar({ name, src, size = 40, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} width={size} height={size} className={cn("shrink-0 rounded-full border-2 border-ink object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-label={name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full border-2 border-ink bg-lavender font-display font-semibold text-plum", className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}
