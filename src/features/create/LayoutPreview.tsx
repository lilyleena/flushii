import { cn } from "@/lib/utils";

/** Tiny CSS illustration of a strip layout for the template picker. */
export function LayoutPreview({ cols, rows, className, filled = true }: { cols: number; rows: number; className?: string; filled?: boolean }) {
  const aspect = cols === 1 ? "4/3" : "1/1";
  const colors = ["bg-pink", "bg-lavender", "bg-baby-blue", "bg-soft-pink"];
  return (
    <div className={cn("inline-flex flex-col gap-[3px] rounded-[3px] border-2 border-ink bg-card p-[4px]", className)} aria-hidden>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${cols}, ${cols === 1 ? "34px" : cols === 2 ? "20px" : "14px"})` }}>
        {Array.from({ length: cols * rows }, (_, i) => (
          <span key={i} className={cn("border border-ink/60", filled ? colors[i % 4] : "bg-white")} style={{ aspectRatio: aspect }} />
        ))}
      </div>
      <span className="h-[5px] rounded-sm bg-ink/20" />
    </div>
  );
}
