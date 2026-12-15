"use client";
import { Camera, Copy, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Controls";
import { toast } from "@/components/ui/Toast";
import { computeLayout } from "../model/layout";
import { getDrawable } from "../assets";
import { useBoothStore } from "../store/booth-store";
import { PhotoAdjustControls } from "./PhotoAdjustControls";

export function PhotoTools({ onReplace }: { onReplace: (index: number) => void }) {
  const comp = useBoothStore((s) => s.composition);
  const assets = useBoothStore((s) => s.assets);
  const selection = useBoothStore((s) => s.selection);
  const select = useBoothStore((s) => s.select);
  const updateAdjust = useBoothStore((s) => s.updateAdjust);
  const applyAll = useBoothStore((s) => s.applyAdjustToAll);
  const setSlotAsset = useBoothStore((s) => s.setSlotAsset);

  const index = selection?.kind === "slot" ? selection.index : null;
  const slot = index !== null ? comp.slots[index] : null;
  const asset = slot?.assetId ? assets[slot.assetId] : null;
  const drawable = slot?.assetId ? getDrawable(slot.assetId) : undefined;
  const layout = computeLayout(comp.layout, comp.style.spacing);

  if (index === null || !slot || !asset || !drawable) {
    return (
      <div className="space-y-3" data-testid="photo-tools-empty">
        <p className="text-muted">Tap a photo on the strip to edit it, then drag to reposition.</p>
        <div className="flex flex-wrap gap-2">
          {comp.slots.map((s, i) => (
            <Chip key={i} onClick={() => (s.assetId ? select({ kind: "slot", index: i }) : onReplace(i))} data-testid={`pick-slot-${i}`}>
              Photo {i + 1}{!s.assetId && " (empty)"}
            </Chip>
          ))}
        </div>
      </div>
    );
  }

  const r = layout.slotRects[index];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="font-display text-lg font-semibold">Photo {index + 1}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => onReplace(index)} data-testid="replace-photo"><Camera className="h-4 w-4" />Replace</Button>
          <Button size="sm" variant="ghost" aria-label="Remove photo" onClick={() => { setSlotAsset(index, null); select(null); }}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      <PhotoAdjustControls
        adjust={slot.adjust}
        onChange={(p) => updateAdjust(index, p)}
        assetId={asset.id}
        drawable={drawable}
        aspect={r.w / r.h}
        imgW={asset.width}
        imgH={asset.height}
      />
      <Button
        block
        variant="blue"
        onClick={() => {
          const { filter, brightness, contrast, saturation, border } = slot.adjust;
          applyAll({ filter, brightness, contrast, saturation, border });
          toast.success("Applied the look to all photos");
        }}
        data-testid="apply-all"
      >
        <Copy className="h-4 w-4" />Use this look on all photos
      </Button>
    </div>
  );
}

export { ImagePlus };
