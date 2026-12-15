"use client";
import { useElementSize } from "../hooks";

/** Sizes its child to the largest box of `aspect` (w/h) that fits the available area. */
export function FitBox({ aspect, children, className }: { aspect: number; children: React.ReactNode; className?: string }) {
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const width = Math.max(0, Math.min(w, h * aspect));
  return (
    <div ref={ref} className={className ?? "flex h-full min-h-0 w-full items-center justify-center"}>
      {w > 0 && h > 0 && <div style={{ width }}>{children}</div>}
    </div>
  );
}
