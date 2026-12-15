import { uid } from "@/lib/utils";
import type { Drawable } from "./render/photo";

export interface Asset {
  id: string;
  /** object URL (local) or same-origin URL (remote) – only for <img> previews */
  url: string;
  width: number;
  height: number;
}

const drawables = new Map<string, Drawable>();

export const getDrawable = (id: string) => drawables.get(id);
export const hasDrawable = (id: string) => drawables.has(id);

export class ImageImportError extends Error {
  constructor(message = "That file doesn't look like a photo we can open.") {
    super(message);
    this.name = "ImageImportError";
  }
}

async function decode(blob: Blob): Promise<{ source: CanvasImageSource; w: number; h: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return { source: bmp, w: bmp.width, h: bmp.height };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new ImageImportError());
      i.src = url;
    });
    return { source: img, w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode image"))), type, quality),
  );
}

/**
 * Imports a user image: decodes (honouring EXIF orientation), downsizes to `maxEdge` and keeps a JPEG
 * copy. The decoded canvas is the immutable source for all later non-destructive edits.
 */
export async function importImage(
  file: Blob,
  opts: { maxEdge?: number; mirror?: boolean } = {},
): Promise<{ asset: Asset; blob: Blob }> {
  if (file.type && !file.type.startsWith("image/")) throw new ImageImportError();
  if (file.size === 0) throw new ImageImportError("That file is empty.");
  const max = opts.maxEdge ?? 2000;
  let dec;
  try {
    dec = await decode(file);
  } catch {
    throw new ImageImportError();
  }
  if (!dec.w || !dec.h) throw new ImageImportError();
  const k = Math.min(1, max / Math.max(dec.w, dec.h));
  const w = Math.max(1, Math.round(dec.w * k)), h = Math.max(1, Math.round(dec.h * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  if (opts.mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(dec.source, 0, 0, w, h);
  if ("close" in dec.source) (dec.source as ImageBitmap).close();
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
  const id = uid("asset");
  drawables.set(id, canvas);
  return { asset: { id, url: URL.createObjectURL(blob), width: w, height: h }, blob };
}

/** Loads a remote (same-origin) image, e.g. a group participant's photo. */
export async function loadRemoteAsset(url: string): Promise<Asset> {
  const key = `remote:${url}`;
  const existing = drawables.get(key) as HTMLImageElement | undefined;
  if (existing) return { id: key, url, width: existing.naturalWidth, height: existing.naturalHeight };
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => res(i);
    i.onerror = () => rej(new ImageImportError("A photo could not be loaded."));
    i.src = url;
  });
  drawables.set(key, img);
  return { id: key, url, width: img.naturalWidth, height: img.naturalHeight };
}
