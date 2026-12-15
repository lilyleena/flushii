"use client";
import { FlipHorizontal2, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { ColorSwatches, Slider, SWATCHES } from "@/components/ui/Controls";
import { cn } from "@/lib/utils";
import { clampPan, renderSlotPhoto, type Drawable } from "../render/photo";
import { FILTERS } from "../render/filters";
import type { FilterId, PhotoAdjust } from "../model/types";

interface Props {
  adjust: PhotoAdjust;
  onChange: (patch: Partial<PhotoAdjust>) => void;
  assetId: string;
  drawable: Drawable;
  aspect: number;
  imgW: number;
  imgH: number;
  /** show frame border controls */
  borders?: boolean;
}

/** Non-destructive photo controls: crop (zoom + pan), rotate, flip, tone, filters and photo border. */
export function PhotoAdjustControls({ adjust, onChange, assetId, drawable, aspect, imgW, imgH, borders = true }: Props) {
  const setClamped = (patch: Partial<PhotoAdjust>) => {
    const next = { ...adjust, ...patch };
    onChange({ ...patch, ...clampPan(imgW, imgH, aspect, next) });
  };
  const rotateBy = (d: number) => {
    let r = adjust.rotation + d;
    r = ((r + 540) % 360) - 180;
    setClamped({ rotation: r });
  };
  const reset = () =>
    onChange({ zoom: 1, panX: 0, panY: 0, rotation: 0, flipX: false, brightness: 0, contrast: 0, saturation: 0, filter: "original" });

  return (
    <div className="space-y-4" data-testid="photo-controls">
      <div>
        <h3 className="mb-2 font-pixel text-[13px] uppercase tracking-wider text-muted">Filters</h3>
        <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Filter">
          {FILTERS.map((f) => (
            <FilterThumb key={f.id} id={f.id} label={f.label} active={adjust.filter === f.id} adjust={adjust} assetId={assetId} drawable={drawable} aspect={aspect} onPick={() => onChange({ filter: f.id })} />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" onClick={() => rotateBy(-90)} aria-label="Rotate left 90 degrees" data-testid="rotate-left"><RotateCcw className="h-4 w-4" />90°</Button>
        <Button variant="secondary" size="sm" onClick={() => rotateBy(90)} aria-label="Rotate right 90 degrees" data-testid="rotate-right"><RotateCw className="h-4 w-4" />90°</Button>
        <Button variant={adjust.flipX ? "primary" : "secondary"} size="sm" onClick={() => onChange({ flipX: !adjust.flipX })} aria-pressed={adjust.flipX} data-testid="flip"><FlipHorizontal2 className="h-4 w-4" />Flip</Button>
      </div>

      <Slider label="Zoom / crop" value={adjust.zoom} min={1} max={4} step={0.01} onChange={(zoom) => setClamped({ zoom })} format={(v) => `${v.toFixed(1)}×`} testId="zoom-slider" />
      <Slider label="Rotate" value={adjust.rotation} min={-180} max={180} step={1} onChange={(rotation) => setClamped({ rotation })} format={(v) => `${v}°`} />
      <Slider label="Brightness" value={adjust.brightness} min={-100} max={100} onChange={(brightness) => onChange({ brightness })} testId="brightness-slider" />
      <Slider label="Contrast" value={adjust.contrast} min={-100} max={100} onChange={(contrast) => onChange({ contrast })} />
      <Slider label="Saturation" value={adjust.saturation} min={-100} max={100} onChange={(saturation) => onChange({ saturation })} />

      {borders && (
        <div className="space-y-3 rounded-2xl bg-card p-3 chunky-sm">
          <h3 className="font-pixel text-[13px] uppercase tracking-wider text-muted">Photo border</h3>
          <Slider label="Thickness" value={adjust.border.width} min={0} max={18} onChange={(width) => onChange({ border: { ...adjust.border, width } })} testId="border-width" />
          <Slider label="Rounded corners" value={adjust.border.radius} min={0} max={48} onChange={(radius) => onChange({ border: { ...adjust.border, radius } })} />
          <ColorSwatches label="Border colour" value={adjust.border.color} colors={SWATCHES} onChange={(color) => onChange({ border: { ...adjust.border, color } })} />
        </div>
      )}
      <Button variant="ghost" size="sm" onClick={reset} data-testid="reset-adjust">Reset edits</Button>
    </div>
  );
}

function FilterThumb({ id, label, active, adjust, assetId, drawable, aspect, onPick }: {
  id: FilterId; label: string; active: boolean; adjust: PhotoAdjust; assetId: string; drawable: Drawable; aspect: number; onPick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = 84, h = Math.max(1, Math.round(84 / aspect));
    c.width = w; c.height = h;
    const out = renderSlotPhoto(assetId, drawable, { ...adjust, filter: id, brightness: 0, contrast: 0, saturation: 0, panX: 0, panY: 0, rotation: 0, zoom: 1 }, w, h);
    c.getContext("2d")!.drawImage(out, 0, 0);
  }, [id, assetId, drawable, aspect, adjust.flipX, adjust]);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={`${label} filter`}
      data-testid={`filter-${id}`}
      onClick={onPick}
      className="flex shrink-0 flex-col items-center gap-1"
    >
      <canvas ref={ref} className={cn("h-16 w-16 rounded-xl border-2 border-ink object-cover", active && "ring-4 ring-pink")} />
      <span className={cn("font-pixel text-[11px]", active ? "text-ink" : "text-muted")}>{label}</span>
    </button>
  );
}
