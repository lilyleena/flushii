"use client";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { CameraBooth } from "@/features/camera/CameraBooth";
import { importImage } from "@/features/editor/assets";
import { useBoothStore } from "@/features/editor/store/booth-store";
import { errorMessage } from "@/services/http";

/**
 * Everything needed to put photos into slots: a source picker, the camera and file upload.
 * Returns an `open(index)` launcher and a `node` to render once.
 */
export function usePhotoIntake() {
  const comp = useBoothStore((s) => s.composition);
  const setSlotAsset = useBoothStore((s) => s.setSlotAsset);
  const select = useBoothStore((s) => s.select);
  const [sheetIndex, setSheetIndex] = useState<number | null>(null);
  const [camera, setCamera] = useState<{ indices: number[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<number | "empties">("empties");
  const [busy, setBusy] = useState(false);

  const aspect = comp.layout.aspect;
  const emptyIndices = () => comp.slots.map((s, i) => (s.assetId ? -1 : i)).filter((i) => i >= 0);

  const place = useCallback(
    async (blobs: Blob[], indices: number[]) => {
      setBusy(true);
      let ok = 0;
      for (let k = 0; k < Math.min(blobs.length, indices.length); k++) {
        try {
          const { asset } = await importImage(blobs[k]);
          setSlotAsset(indices[k], asset);
          ok++;
        } catch (e) {
          toast.error(errorMessage(e, "We couldn't open that photo. Try a JPEG or PNG."));
        }
      }
      setBusy(false);
      return ok;
    },
    [setSlotAsset],
  );

  const open = useCallback((index: number) => setSheetIndex(index), []);
  const openSequence = useCallback(() => {
    const e = emptyIndices();
    setCamera({ indices: e.length ? e : comp.slots.map((_, i) => i) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comp.slots]);
  const openUploadAll = useCallback(() => { uploadTarget.current = "empties"; fileRef.current?.click(); }, []);

  const node = (
    <>
      <Sheet open={sheetIndex !== null} onClose={() => setSheetIndex(null)} title={sheetIndex !== null && comp.slots[sheetIndex]?.assetId ? `Photo ${sheetIndex + 1}` : "Add a photo"} testId="photo-source-sheet">
        {sheetIndex !== null && (
          <div className="space-y-3">
            <Button block size="lg" onClick={() => { setCamera({ indices: [sheetIndex] }); setSheetIndex(null); }} data-testid="source-camera">
              <Camera className="h-5 w-5" />{comp.slots[sheetIndex]?.assetId ? "Retake with camera" : "Take a photo"}
            </Button>
            <Button block size="lg" variant="lavender" onClick={() => { uploadTarget.current = sheetIndex; setSheetIndex(null); fileRef.current?.click(); }} data-testid="source-upload">
              <ImagePlus className="h-5 w-5" />{comp.slots[sheetIndex]?.assetId ? "Replace from device" : "Upload from device"}
            </Button>
            {comp.slots[sheetIndex]?.assetId && (
              <Button block variant="ghost" onClick={() => { setSlotAsset(sheetIndex, null); select(null); setSheetIndex(null); }} data-testid="source-remove">
                <Trash2 className="h-4 w-4" />Remove photo
              </Button>
            )}
          </div>
        )}
      </Sheet>

      <CameraBooth
        open={camera !== null}
        onClose={() => setCamera(null)}
        aspect={aspect}
        count={camera?.indices.length ?? 1}
        title={camera && camera.indices.length > 1 ? `${camera.indices.length} photos, one after another` : undefined}
        onDone={async (blobs) => {
          const idx = camera?.indices ?? [];
          setCamera(null);
          await place(blobs, idx);
          if (idx.length === 1) select({ kind: "slot", index: idx[0] });
        }}
      />

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        data-testid="photo-file-input"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (!files.length) return;
          const target = uploadTarget.current;
          const indices = target === "empties" ? emptyIndices() : [target];
          if (!indices.length) { toast.info("All slots are full. Tap a photo to replace it."); return; }
          const n = await place(files, indices);
          if (n && target !== "empties") select({ kind: "slot", index: target });
          if (files.length > indices.length) toast.info(`Only ${indices.length} slot${indices.length > 1 ? "s were" : " was"} free, so extra photos were skipped.`);
        }}
      />
      {busy && <div className="fixed inset-x-0 top-1/2 z-[55] mx-auto w-fit rounded-2xl border-2 border-ink bg-card px-4 py-3 font-pixel" role="status">Processing photos…</div>}
    </>
  );

  return { open, openSequence, openUploadAll, node, busy };
}
