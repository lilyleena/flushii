"use client";
import { Chip, ColorSwatches, Slider, Switch, SWATCHES } from "@/components/ui/Controls";
import { formatStripDate } from "@/lib/utils";
import { FONT_FAMILY, FONT_IDS, FONT_LABEL } from "../render/fonts";
import type { FrameStyle, PatternId } from "../model/types";
import { useBoothStore } from "../store/booth-store";

const PATTERNS: { id: PatternId; label: string }[] = [
  { id: "none", label: "Plain" }, { id: "dots", label: "Dots" }, { id: "gingham", label: "Gingham" }, { id: "stripes", label: "Stripes" },
  { id: "checker", label: "Checker" }, { id: "stars", label: "Stars" }, { id: "hearts", label: "Hearts" }, { id: "grid", label: "Grid" },
];
const FRAMES: { id: FrameStyle; label: string }[] = [
  { id: "none", label: "None" }, { id: "solid", label: "Solid" }, { id: "dashed", label: "Dashed" }, { id: "pixel", label: "Pixel" }, { id: "double", label: "Double" }, { id: "scallop", label: "Scallop" },
];

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 font-pixel text-[13px] uppercase tracking-wider text-muted">{children}</h3>;

export function StripTools() {
  const style = useBoothStore((s) => s.composition.style);
  const update = useBoothStore((s) => s.updateStyle);

  return (
    <div className="space-y-5" data-testid="strip-tools">
      <section>
        <H>Background</H>
        <ColorSwatches label="Background colour" value={style.background.color} colors={SWATCHES} onChange={(color) => update({ background: { ...style.background, color } })} />
        <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Pattern">
          {PATTERNS.map((p) => <Chip key={p.id} active={style.background.pattern === p.id} onClick={() => update({ background: { ...style.background, pattern: p.id } })} role="radio" aria-checked={style.background.pattern === p.id} data-testid={`pattern-${p.id}`}>{p.label}</Chip>)}
        </div>
        {style.background.pattern !== "none" && (
          <div className="mt-3"><span className="mb-1 block text-sm font-bold">Pattern colour</span>
            <ColorSwatches label="Pattern colour" value={style.background.patternColor} colors={SWATCHES} onChange={(patternColor) => update({ background: { ...style.background, patternColor } })} />
          </div>
        )}
      </section>

      <section>
        <H>Frame</H>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Border style">
          {FRAMES.map((f) => <Chip key={f.id} active={style.frame.style === f.id} onClick={() => update({ frame: { ...style.frame, style: f.id } })} role="radio" aria-checked={style.frame.style === f.id} data-testid={`frame-${f.id}`}>{f.label}</Chip>)}
        </div>
        {style.frame.style !== "none" && (
          <div className="mt-3 space-y-3">
            <ColorSwatches label="Frame colour" value={style.frame.color} colors={SWATCHES} onChange={(color) => update({ frame: { ...style.frame, color } })} />
            <Slider label="Frame thickness" value={style.frame.width} min={2} max={14} onChange={(width) => update({ frame: { ...style.frame, width } })} />
          </div>
        )}
      </section>

      <section>
        <Slider label="Space between photos" value={style.spacing} min={4} max={40} onChange={(spacing) => update({ spacing })} testId="spacing-slider" />
      </section>

      <section className="space-y-3">
        <H>Caption</H>
        <input
          data-testid="caption-input"
          aria-label="Caption"
          value={style.caption}
          maxLength={40}
          placeholder="Add a caption"
          onChange={(e) => update({ caption: e.target.value })}
          className="chunky-sm h-12 w-full rounded-2xl bg-card px-4 outline-none focus:ring-4 focus:ring-lavender"
        />
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {FONT_IDS.map((f) => <Chip key={f} active={style.captionFont === f} onClick={() => update({ captionFont: f })} style={{ fontFamily: FONT_FAMILY[f] }}>{FONT_LABEL[f]}</Chip>)}
        </div>
        <ColorSwatches label="Caption colour" value={style.captionColor} colors={SWATCHES} onChange={(captionColor) => update({ captionColor })} />
      </section>

      <section>
        <Switch checked={style.showDate} onChange={(showDate) => update({ showDate })} label="Date label" description="Show a little date stamp under the caption" />
        {style.showDate && (
          <div className="mt-2 flex gap-2">
            <input
              aria-label="Date label text"
              data-testid="date-input"
              value={style.dateText}
              maxLength={24}
              onChange={(e) => update({ dateText: e.target.value })}
              className="chunky-sm h-12 min-w-0 flex-1 rounded-2xl bg-card px-4 font-pixel outline-none focus:ring-4 focus:ring-lavender"
            />
            <input
              type="date"
              aria-label="Pick a date"
              onChange={(e) => e.target.value && update({ dateText: formatStripDate(new Date(`${e.target.value}T12:00:00`)) })}
              className="chunky-sm h-12 w-14 rounded-2xl bg-card px-2 outline-none"
            />
          </div>
        )}
      </section>
    </div>
  );
}
