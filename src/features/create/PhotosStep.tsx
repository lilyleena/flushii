"use client";
import { Camera, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FitBox } from "@/features/editor/components/FitBox";
import { StripCanvas } from "@/features/editor/components/StripCanvas";
import { filledCount } from "@/features/editor/model/defaults";
import { computeLayout } from "@/features/editor/model/layout";
import { useBoothStore } from "@/features/editor/store/booth-store";

interface Props {
  onOpenSlot: (i: number) => void;
  onSequence: () => void;
  onUploadAll: () => void;
  title?: string;
  hint?: string;
}

export function PhotosStep({ onOpenSlot, onSequence, onUploadAll, title = "Add your photos", hint }: Props) {
  const comp = useBoothStore((s) => s.composition);
  const assets = useBoothStore((s) => s.assets);
  const layout = computeLayout(comp.layout, comp.style.spacing);
  const total = comp.slots.length;
  const done = filledCount(comp);

  return (
    <div className="space-y-4 pt-1" data-testid="step-photos">
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">{title}</h2>
        <p className="mt-1 text-muted" data-testid="photo-progress">{hint ?? `${done} of ${total} photos added. Tap a slot, or use the booth.`}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" onClick={onSequence} data-testid="photobooth-mode"><Camera className="h-5 w-5" />Booth mode</Button>
        <Button size="lg" variant="lavender" onClick={onUploadAll} data-testid="upload-photos"><ImagePlus className="h-5 w-5" />Upload</Button>
      </div>
      <div className="chunky rounded-3xl bg-tint p-3">
        <div className="h-[48dvh] min-h-[260px]">
          <FitBox aspect={layout.width / layout.height}>
            <StripCanvas composition={comp} assets={assets} placeholders testId="photos-preview">
              {layout.slotRects.map((r, i) => (
                <button
                  key={i}
                  aria-label={comp.slots[i].assetId ? `Change photo ${i + 1}` : `Add photo ${i + 1}`}
                  data-testid={`slot-${i}`}
                  onClick={() => onOpenSlot(i)}
                  className="absolute rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-lavender"
                  style={{ left: `${(r.x / layout.width) * 100}%`, top: `${(r.y / layout.height) * 100}%`, width: `${(r.w / layout.width) * 100}%`, height: `${(r.h / layout.height) * 100}%` }}
                />
              ))}
            </StripCanvas>
          </FitBox>
        </div>
      </div>
    </div>
  );
}
