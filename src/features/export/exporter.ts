import { canvasToBlob } from "@/features/editor/assets";
import { getDrawable } from "@/features/editor/assets";
import type { Composition, ExportFormat, ImageType } from "@/features/editor/model/types";
import { ensureFonts } from "@/features/editor/render/fonts";
import { computeExportSize, renderExport } from "@/features/editor/render/render";

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  type: ImageType;
  format: ExportFormat;
}

/**
 * Exports through the very same `renderComposition` used by the editor preview, just at a higher
 * pixel density (quality = pixels per logical unit; 3 ≈ 1650 px wide for a single-column strip).
 */
export async function exportComposition(
  comp: Composition,
  format: ExportFormat,
  type: ImageType,
  quality = 3,
): Promise<ExportResult> {
  await ensureFonts();
  const canvas = document.createElement("canvas");
  renderExport(canvas, comp, (id) => getDrawable(id), format, quality);
  const blob = await canvasToBlob(canvas, type === "png" ? "image/png" : "image/jpeg", 0.95);
  return { blob, width: canvas.width, height: canvas.height, type, format };
}

export async function makeThumbnail(blob: Blob, width = 420): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, width / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return canvasToBlob(c, "image/jpeg", 0.82);
}

export const previewSize = computeExportSize;

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const fileNameFor = (title: string, format: ExportFormat, type: ImageType) =>
  `flushii-${(title || "strip").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "strip"}-${format}.${type === "png" ? "png" : "jpg"}`;
