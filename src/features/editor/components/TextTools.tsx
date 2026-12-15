"use client";
import { AlignCenter, AlignLeft, AlignRight, Trash2, Type } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip, ColorSwatches, Segmented, Slider, Switch, SWATCHES } from "@/components/ui/Controls";
import { haptic } from "@/features/telegram/haptics";
import { FONT_FAMILY, FONT_IDS, FONT_LABEL } from "../render/fonts";
import { useBoothStore } from "../store/booth-store";

const PRESETS = ["Besties Forever", "Love You!", "December Memories", "Our Little Moments"];

export function TextTools() {
  const addText = useBoothStore((s) => s.addText);
  const selection = useBoothStore((s) => s.selection);
  const overlays = useBoothStore((s) => s.composition.overlays);
  const update = useBoothStore((s) => s.updateOverlay);
  const remove = useBoothStore((s) => s.removeOverlay);
  const sel = selection?.kind === "overlay" ? overlays.find((o) => o.id === selection.id) : null;
  const t = sel?.type === "text" ? sel : null;

  return (
    <div className="space-y-4" data-testid="text-tools">
      <Button block variant="lavender" onClick={() => addText()} data-testid="add-text"><Type className="h-5 w-5" />Add text</Button>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {PRESETS.map((p) => <Chip key={p} onClick={() => addText(p)} data-testid="text-preset">{p}</Chip>)}
      </div>

      {t ? (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Your text</span>
            <textarea
              data-testid="text-input"
              value={t.text}
              rows={2}
              maxLength={80}
              onChange={(e) => update(t.id, { text: e.target.value })}
              className="chunky-sm w-full resize-none rounded-2xl bg-card px-4 py-3 text-base outline-none focus:ring-4 focus:ring-lavender"
            />
          </label>
          <div>
            <span className="mb-1 block text-sm font-bold">Font</span>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Font">
              {FONT_IDS.map((f) => (
                <Chip key={f} active={t.font === f} onClick={() => update(t.id, { font: f })} style={{ fontFamily: FONT_FAMILY[f] }} role="radio" aria-checked={t.font === f}>{FONT_LABEL[f]}</Chip>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm font-bold">Colour</span>
            <ColorSwatches label="Text colour" value={t.color} colors={SWATCHES} onChange={(color) => update(t.id, { color })} />
          </div>
          <Slider label="Size" value={Math.round(t.size * 1000)} min={30} max={200} onChange={(v) => update(t.id, { size: v / 1000 })} />
          <Slider label="Rotation" value={t.rotation} min={-180} max={180} onChange={(rotation) => update(t.id, { rotation })} format={(v) => `${v}°`} />
          <Segmented
            label="Alignment"
            value={t.align}
            onChange={(align) => update(t.id, { align })}
            options={[
              { value: "left", label: <AlignLeft className="mx-auto h-5 w-5" aria-label="Align left" /> },
              { value: "center", label: <AlignCenter className="mx-auto h-5 w-5" aria-label="Align centre" /> },
              { value: "right", label: <AlignRight className="mx-auto h-5 w-5" aria-label="Align right" /> },
            ]}
          />
          <Switch checked={t.outline} onChange={(outline) => update(t.id, { outline })} label="Outline" description="Easier to read on busy photos" />
          <Button variant="danger" block onClick={() => { haptic.impact("medium"); remove(t.id); }} data-testid="delete-text"><Trash2 className="h-4 w-4" />Delete text</Button>
        </div>
      ) : (
        <p className="text-sm text-muted">Add text, then tap it on the strip to edit. Drag to move; drag the corner handle to resize and rotate.</p>
      )}
    </div>
  );
}
