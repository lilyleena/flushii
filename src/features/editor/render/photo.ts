import { clamp } from "@/lib/utils";
import type { PhotoAdjust } from "../model/types";
import { applyColor, hasPixelWork } from "./filters";

export type Drawable = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const rad = (d: number) => (d * Math.PI) / 180;

/** Scale needed so a (possibly rotated) image fully covers a slot at zoom 1. */
function coverScale(iw: number, ih: number, sw: number, sh: number, theta: number): number {
  const c = Math.abs(Math.cos(theta)), s = Math.abs(Math.sin(theta));
  const a = iw / 2, b = ih / 2, u = sw / 2, v = sh / 2;
  return Math.max((u * c + v * s) / a, (u * s + v * c) / b);
}

/** Keeps the pan inside the area where the photo still covers the whole slot. */
export function clampPan(
  iw: number,
  ih: number,
  slotAspect: number,
  adj: Pick<PhotoAdjust, "zoom" | "panX" | "panY" | "rotation">,
): { panX: number; panY: number } {
  const sw = slotAspect, sh = 1;
  const theta = rad(adj.rotation);
  const s = coverScale(iw, ih, sw, sh, theta) * adj.zoom;
  const c = Math.cos(theta), sn = Math.sin(theta);
  const ac = Math.abs(c), as = Math.abs(sn);
  const px = adj.panX * sw, py = adj.panY * sh;
  // slot centre relative to image centre, in image frame
  const qx0 = -(px * c + py * sn);
  const qy0 = -(-px * sn + py * c);
  const maxX = Math.max(0, (iw / 2) * s - ((sw / 2) * ac + (sh / 2) * as));
  const maxY = Math.max(0, (ih / 2) * s - ((sw / 2) * as + (sh / 2) * ac));
  const qx = clamp(qx0, -maxX, maxX), qy = clamp(qy0, -maxY, maxY);
  const nx = -(qx * c - qy * sn), ny = -(qx * sn + qy * c);
  return { panX: nx / sw, panY: ny / sh };
}

const cache = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 48;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function adjustKey(a: PhotoAdjust): string {
  return [a.zoom, a.panX.toFixed(4), a.panY.toFixed(4), a.rotation, a.flipX ? 1 : 0, a.brightness, a.contrast, a.saturation, a.filter].join("|");
}

/**
 * Renders the framed + colour-processed photo for one slot at a pixel size.
 * Pure function of (image, adjust, size) → cached, so dragging stickers never re-processes pixels.
 */
export function renderSlotPhoto(
  assetId: string,
  img: Drawable,
  adj: PhotoAdjust,
  pxW: number,
  pxH: number,
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(pxW)), h = Math.max(1, Math.round(pxH));
  const key = `${assetId}|${w}x${h}|${adjustKey(adj)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const iw = (img as { width: number }).width, ih = (img as { height: number }).height;
  const out = makeCanvas(w, h);
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";

  const { panX, panY } = clampPan(iw, ih, w / h, adj);
  const theta = rad(adj.rotation);
  const s = coverScale(iw, ih, w, h, theta) * adj.zoom;
  ctx.save();
  ctx.translate(w / 2 + panX * w, h / 2 + panY * h);
  ctx.rotate(theta);
  ctx.scale(adj.flipX ? -s : s, s);
  ctx.drawImage(img, -iw / 2, -ih / 2);
  ctx.restore();

  if (hasPixelWork(adj)) {
    const data = ctx.getImageData(0, 0, w, h);
    applyColor(data, adj);
    ctx.putImageData(data, 0, 0);
  }

  cache.set(key, out);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
  return out;
}
