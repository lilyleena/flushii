"use client";
import { Minus, Plus } from "lucide-react";
import { Chip } from "@/components/ui/Controls";
import { FitBox } from "@/features/editor/components/FitBox";
import { StripCanvas } from "@/features/editor/components/StripCanvas";
import { computeLayout } from "@/features/editor/model/layout";
import { COLLECTIONS, CUSTOM_LIMITS, LAYOUTS, TEMPLATES } from "@/features/editor/model/templates";
import { useBoothStore } from "@/features/editor/store/booth-store";
import { Button } from "@/components/ui/Button";
import { cn, clamp } from "@/lib/utils";
import { LayoutPreview } from "./LayoutPreview";

export function TemplateStep() {
  const layoutId = useBoothStore((s) => s.layoutId);
  const custom = useBoothStore((s) => s.customLayout);
  const themeId = useBoothStore((s) => s.themeId);
  const comp = useBoothStore((s) => s.composition);
  const assets = useBoothStore((s) => s.assets);
  const chooseLayout = useBoothStore((s) => s.chooseLayout);
  const chooseTheme = useBoothStore((s) => s.chooseTheme);
  const layout = computeLayout(comp.layout, comp.style.spacing);
  const count = comp.layout.cols * comp.layout.rows;

  return (
    <div className="space-y-5 pt-1" data-testid="step-template">
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">Pick a strip</h2>
        <p className="mt-1 text-muted">Choose a layout, then a look. You can restyle everything later.</p>
      </div>

      <section aria-label="Layout">
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2" role="radiogroup" aria-label="Layout">
          {[...LAYOUTS, { id: "custom", label: "Custom", hint: `${custom.cols}×${custom.rows}`, layout: { cols: custom.cols, rows: custom.rows, aspect: 1 } }].map((l) => {
            const active = layoutId === l.id;
            return (
              <button
                key={l.id}
                role="radio"
                aria-checked={active}
                data-testid={`layout-${l.id}`}
                onClick={() => chooseLayout(l.id)}
                className={cn("chunky-sm flex w-[92px] shrink-0 flex-col items-center gap-2 rounded-2xl p-3 transition-transform active:translate-y-[2px]", active ? "bg-pink" : "bg-card")}
              >
                <div className="flex h-[84px] items-center justify-center">
                  <LayoutPreview cols={l.layout.cols} rows={l.layout.rows} className="scale-[.62]" />
                </div>
                <span className="font-display text-sm font-semibold leading-none">{l.label}</span>
                <span className="font-pixel text-[11px] leading-none text-muted">{l.hint}</span>
              </button>
            );
          })}
        </div>

        {layoutId === "custom" && (
          <div className="chunky-sm mt-2 grid grid-cols-2 gap-3 rounded-2xl bg-card p-3" data-testid="custom-layout">
            {(["cols", "rows"] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="font-semibold">{k === "cols" ? "Columns" : "Rows"}</span>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" className="h-10 w-10 px-0" aria-label={`Fewer ${k}`} onClick={() => chooseLayout("custom", { ...custom, [k]: clamp(custom[k] - 1, CUSTOM_LIMITS[k][0], CUSTOM_LIMITS[k][1]) })}><Minus className="h-4 w-4" /></Button>
                  <span className="w-5 text-center font-pixel text-lg" data-testid={`custom-${k}`}>{custom[k]}</span>
                  <Button size="sm" variant="secondary" className="h-10 w-10 px-0" aria-label={`More ${k}`} onClick={() => chooseLayout("custom", { ...custom, [k]: clamp(custom[k] + 1, CUSTOM_LIMITS[k][0], CUSTOM_LIMITS[k][1]) })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Preview" className="chunky rounded-3xl bg-tint p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-pixel text-[13px] uppercase tracking-wider text-muted">Preview</span>
          <span className="font-pixel text-[13px] text-muted">{count} photos</span>
        </div>
        <div className="h-[38dvh] min-h-[240px]">
          <FitBox aspect={layout.width / layout.height}>
            <StripCanvas composition={comp} assets={assets} placeholders testId="template-preview" />
          </FitBox>
        </div>
      </section>

      <section aria-label="Looks">
        {COLLECTIONS.map((c) => (
          <div key={c.id} className="mb-3">
            <h3 className="mb-2 font-pixel text-[13px] uppercase tracking-wider text-muted">{c.label}</h3>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {TEMPLATES.filter((t) => t.collection === c.id).map((t) => (
                <Chip key={t.id} active={themeId === t.id} onClick={() => chooseTheme(t.id)} data-testid={`theme-${t.id}`}>
                  <span className="h-4 w-4 rounded-full border-2 border-ink" style={{ background: t.style.background?.color ?? "#FFE0EC" }} aria-hidden />
                  {t.name}
                </Chip>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
