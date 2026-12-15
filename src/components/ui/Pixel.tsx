"use client";
import { spriteToDataUri } from "@/features/editor/stickers/sprites";
import { cn } from "@/lib/utils";

export function PixelIcon({ name, size = 32, className, label }: { name: string; size?: number; className?: string; label?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={spriteToDataUri(name)} width={size} height={size} alt={label ?? ""} aria-hidden={label ? undefined : true} className={cn("pixelated select-none", className)} draggable={false} />;
}

/** A few gently twinkling decorative pixels. Purely decorative, motion-safe. */
export function Sparkles({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden>
      <PixelIcon name="sparkle-yellow" size={22} className="anim-twinkle absolute left-[8%] top-[14%]" />
      <PixelIcon name="star-pink" size={18} className="anim-twinkle absolute right-[10%] top-[8%] [animation-delay:.8s]" />
      <PixelIcon name="heart-lavender" size={18} className="anim-bob absolute right-[22%] bottom-[10%]" />
      <PixelIcon name="sparkle-lavender" size={16} className="anim-twinkle absolute left-[18%] bottom-[18%] [animation-delay:1.4s]" />
    </div>
  );
}

export function PixelLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-pixel text-[13px] uppercase tracking-wider text-muted", className)}>{children}</span>;
}

/** Cute loading animation: three bouncing pixel hearts. */
export function Loader({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 py-10", className)} role="status" aria-label={label}>
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <PixelIcon key={i} name={["heart-pink", "heart-lavender", "heart-blue"][i]} size={26} className="anim-bob" />
        ))}
      </div>
      <span className="font-pixel text-sm text-muted">{label}…</span>
    </div>
  );
}

export function EmptyState({
  icon = "camera",
  title,
  body,
  action,
  className,
}: {
  icon?: string;
  title: string;
  body: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-line bg-card/60 px-6 py-10 text-center", className)} data-testid="empty-state">
      <PixelIcon name={icon} size={64} className="anim-bob" />
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      <p className="max-w-[28ch] text-muted">{body}</p>
      {action}
    </div>
  );
}
