import { canvasToBlob, getDrawable } from "../assets";
import type { PhotoAdjust } from "../model/types";
import { renderSlotPhoto } from "./photo";

/** Bakes one framed + filtered photo (what a participant sees in the framing step) to a JPEG. */
export async function bakeSlotBlob(assetId: string, adjust: PhotoAdjust, aspect: number, width = 1200): Promise<Blob> {
  const img = getDrawable(assetId);
  if (!img) throw new Error("Photo isn't loaded.");
  const w = width, h = Math.round(width / aspect);
  const out = renderSlotPhoto(assetId, img, adjust, w, h);
  return canvasToBlob(out, "image/jpeg", 0.9);
}
