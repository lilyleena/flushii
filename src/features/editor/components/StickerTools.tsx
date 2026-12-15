"use client";
import { Minus, Plus, RotateCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Controls";
import { PixelIcon } from "@/components/ui/Pixel";
import { clamp } from "@/lib/utils";
import { haptic } from "@/features/telegram/haptics";
import { CATEGORY_LABELS, STICKER_CATEGORIES, spritesIn, type StickerCategory } from "../stickers/sprites";
import { useBoothStore } from "../store/booth-store";

export function StickerTools() {
  const [cat, setCat] = useState<StickerCategory>("hearts");
  const addSticker = useBoothStore((s) => s.addSticker);
  const selection = useBoothStore((s) => s.selection);
  const overlays = useBoothStore((s) => s.composition.overlays);
  const update = useBoothStore((s) => s.updateOverlay);
  const remove = useBoothStore((s) => s.removeOverlay);
  const sel = selection?.kind === "overlay" ? overlays.find((o) => o.id === selection.id) : null;

  return (
    <div className="space-y-3" data-testid="sticker-tools">
      {sel?.type === "sticker" && (
        <div className="chunky-sm flex items-center gap-2 rounded-2xl bg-card p-2">
          <PixelIcon name={sel.spriteId} size={34} />
          <Button size="sm" variant="secondary" aria-label="Smaller" onClick={() => update(sel.id, { size: clamp(sel.size * 0.88, 0.05, 0.9) })}><Minus className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" aria-label="Bigger" onClick={() => update(sel.id, { size: clamp(sel.size * 1.14, 0.05, 0.9) })}><Plus className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" aria-label="Rotate sticker" onClick={() => update(sel.id, { rotation: ((sel.rotation + 15 + 180) % 360) - 180 })}><RotateCw className="h-4 w-4" /></Button>
          <Button size="sm" variant="danger" className="ml-auto" aria-label="Delete sticker" onClick={() => { haptic.impact("medium"); remove(sel.id); }} data-testid="delete-sticker"><Trash2 className="h-4 w-4" /></Button>
        </div>
      )}
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Sticker categories">
        {STICKER_CATEGORIES.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)} role="tab" aria-selected={cat === c} data-testid={`sticker-cat-${c}`}>{CATEGORY_LABELS[c]}</Chip>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-2" role="list">
        {spritesIn(cat).map((s) => (
          <button
            key={s.id}
            role="listitem"
            aria-label={`Add ${s.label} sticker`}
            data-testid={`sticker-${s.id}`}
            onClick={() => { haptic.impact("light"); addSticker(s.id); }}
            className="chunky-sm flex aspect-square items-center justify-center rounded-2xl bg-card transition-transform active:translate-y-[2px] hover:bg-soft-pink"
          >
            <PixelIcon name={s.id} size={40} />
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">Tap to add. Drag a sticker to move it, and drag its corner handle to resize and rotate.</p>
    </div>
  );
}
