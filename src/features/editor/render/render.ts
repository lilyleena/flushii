import { computeLayout } from "../model/layout";
import type { Composition, ExportFormat } from "../model/types";
import { drawSprite } from "../stickers/sprites";
import { drawBackground, drawFrame, roundRectPath } from "./decor";
import { fontString } from "./fonts";
import { drawOverlay } from "./overlays";
import { renderSlotPhoto, type Drawable } from "./photo";

export interface SlotUiState {
  state: "empty" | "reserved" | "completed";
  label?: string | null;
}

export interface RenderOptions {
  /** pixels per logical unit */
  scale: number;
  /** draw "add photo" placeholders (editor / group room) instead of blank frames */
  placeholders?: boolean;
  slotStates?: SlotUiState[];
  /** skip overlays – used to bake group photos */
  skipOverlays?: boolean;
}

export type ImageLookup = (assetId: string) => Drawable | undefined;

export function stripSize(c: Composition) {
  const l = computeLayout(c.layout, c.style.spacing);
  return { width: l.width, height: l.height };
}

export function renderComposition(
  ctx: CanvasRenderingContext2D,
  comp: Composition,
  images: ImageLookup,
  opts: RenderOptions,
): void {
  const layout = computeLayout(comp.layout, comp.style.spacing);
  const { width: W, height: H } = layout;
  const k = opts.scale;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx, W, H, comp.style.background);
  drawFrame(ctx, W, H, comp.style.frame);

  comp.slots.forEach((slot, i) => {
    const r = layout.slotRects[i];
    if (!r) return;
    const img = slot.assetId ? images(slot.assetId) : undefined;
    const ui = opts.slotStates?.[i];

    // soft hard-edged shadow
    ctx.fillStyle = "rgba(52,36,63,0.16)";
    roundRectPath(ctx, r.x, r.y + 4, r.w, r.h, slot.adjust.border.radius);
    ctx.fill();

    if (img && slot.assetId) {
      const px = renderSlotPhoto(slot.assetId, img, slot.adjust, r.w * k, r.h * k);
      ctx.save();
      roundRectPath(ctx, r.x, r.y, r.w, r.h, slot.adjust.border.radius);
      ctx.clip();
      ctx.drawImage(px, r.x, r.y, r.w, r.h);
      const b = slot.adjust.border;
      if (b.width > 0) {
        ctx.lineWidth = b.width * 2;
        ctx.strokeStyle = b.color;
        roundRectPath(ctx, r.x, r.y, r.w, r.h, b.radius);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      drawEmptySlot(ctx, r, i, !!opts.placeholders, ui);
    }
  });

  drawFooter(ctx, comp, layout.footer);
  if (!opts.skipOverlays) for (const o of comp.overlays) drawOverlay(ctx, o, W, H);
  ctx.restore();
}

function drawEmptySlot(
  ctx: CanvasRenderingContext2D,
  r: { x: number; y: number; w: number; h: number },
  index: number,
  placeholders: boolean,
  ui?: SlotUiState,
) {
  const reserved = ui?.state === "reserved";
  ctx.fillStyle = reserved ? "rgba(205,187,255,0.85)" : "rgba(255,255,255,0.72)";
  roundRectPath(ctx, r.x, r.y, r.w, r.h, 4);
  ctx.fill();
  if (!placeholders) return;
  ctx.save();
  ctx.strokeStyle = "rgba(52,36,63,0.45)";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  roundRectPath(ctx, r.x + 6, r.y + 6, r.w - 12, r.h - 12, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const sz = Math.min(r.w, r.h) * 0.34;
  drawSprite(ctx, reserved ? "face-sleepy" : "camera", cx, cy - sz * 0.18, sz);
  ctx.fillStyle = "#34243F";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = fontString("pixel", Math.max(14, sz * 0.3));
  const label = ui?.label ?? (reserved ? "joining…" : `#${index + 1}`);
  ctx.fillText(label.length > 16 ? label.slice(0, 15) + "…" : label, cx, cy + sz * 0.66);
  ctx.restore();
}

function drawFooter(ctx: CanvasRenderingContext2D, comp: Composition, f: { x: number; y: number; w: number; h: number }) {
  const { caption, captionFont, captionColor, showDate, dateText } = comp.style;
  const hasCaption = caption.trim().length > 0;
  const hasDate = showDate && dateText.trim().length > 0;
  if (!hasCaption && !hasDate) return;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = captionColor;
  const maxW = f.w - 90;
  if (hasCaption) {
    let px = 38;
    ctx.font = fontString(captionFont, px);
    const w = ctx.measureText(caption).width;
    if (w > maxW) { px = Math.max(16, (px * maxW) / w); ctx.font = fontString(captionFont, px); }
    ctx.fillText(caption, f.x + f.w / 2, f.y + (hasDate ? 44 : f.h / 2 - 2));
  }
  if (hasDate) {
    ctx.font = fontString("pixel", 19);
    ctx.globalAlpha = 0.8;
    ctx.fillText(dateText, f.x + f.w / 2, f.y + (hasCaption ? 88 : f.h / 2));
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ export */

export const EXPORT_FORMATS: Record<ExportFormat, { label: string; hint: string; w?: number; h?: number }> = {
  strip: { label: "Photo strip", hint: "Original strip" },
  story: { label: "Story 9:16", hint: "1080 × 1920", w: 1080, h: 1920 },
  square: { label: "Square 1:1", hint: "1080 × 1080", w: 1080, h: 1080 },
  portrait: { label: "Post 4:5", hint: "1080 × 1350", w: 1080, h: 1350 },
};

export interface ExportSize {
  width: number;
  height: number;
  /** where the strip sits inside the output */
  strip: { x: number; y: number; w: number; h: number; scale: number };
}

export function computeExportSize(comp: Composition, format: ExportFormat, quality = 3): ExportSize {
  const { width: W, height: H } = stripSize(comp);
  const fmt = EXPORT_FORMATS[format];
  if (!fmt.w || !fmt.h) {
    const scale = quality;
    return { width: Math.round(W * scale), height: Math.round(H * scale), strip: { x: 0, y: 0, w: W * scale, h: H * scale, scale } };
  }
  const margin = format === "story" ? 0.07 : 0.06;
  const availW = fmt.w * (1 - margin * 2), availH = fmt.h * (1 - margin * 2);
  const scale = Math.min(availW / W, availH / H);
  const w = W * scale, h = H * scale;
  return { width: fmt.w, height: fmt.h, strip: { x: (fmt.w - w) / 2, y: (fmt.h - h) / 2, w, h, scale } };
}

export function renderExport(
  canvas: HTMLCanvasElement,
  comp: Composition,
  images: ImageLookup,
  format: ExportFormat,
  quality = 3,
): void {
  const size = computeExportSize(comp, format, quality);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d")!;
  if (format !== "strip") {
    drawBackdrop(ctx, size, comp);
    ctx.save();
    ctx.translate(size.strip.x, size.strip.y);
    ctx.shadowColor = "rgba(52,36,63,0.28)";
    ctx.shadowBlur = size.strip.scale * 22;
    ctx.shadowOffsetY = size.strip.scale * 10;
    ctx.fillStyle = comp.style.background.color;
    ctx.fillRect(0, 0, size.strip.w, size.strip.h);
    ctx.restore();
    ctx.save();
    ctx.translate(size.strip.x, size.strip.y);
    renderComposition(ctx, comp, images, { scale: size.strip.scale });
    ctx.restore();
  } else {
    renderComposition(ctx, comp, images, { scale: size.strip.scale });
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, size: ExportSize, comp: Composition) {
  const bg = comp.style.background;
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.restore();
  ctx.save();
  ctx.scale(size.width / 540, size.width / 540);
  drawBackground(ctx, 540, size.height / (size.width / 540), { ...bg, color: "rgba(255,255,255,0)" });
  ctx.restore();
}
