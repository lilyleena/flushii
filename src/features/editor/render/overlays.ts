import { drawSprite } from "../stickers/sprites";
import type { Overlay, TextOverlay } from "../model/types";
import { fontString } from "./fonts";

let measureCtx: CanvasRenderingContext2D | null = null;
function mctx() {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d")!;
  return measureCtx;
}

const LINE_HEIGHT = 1.18;

export function measureText(o: TextOverlay, stripW: number): { w: number; h: number; lines: string[]; px: number } {
  const px = o.size * stripW;
  const ctx = mctx();
  ctx.font = fontString(o.font, px);
  const lines = (o.text || " ").split("\n");
  const w = Math.max(...lines.map((l) => ctx.measureText(l || " ").width));
  return { w: w + px * 0.3, h: lines.length * px * LINE_HEIGHT + px * 0.1, lines, px };
}

/** Bounding box (logical units, unrotated) used for hit areas in the editor. */
export function overlayBox(o: Overlay, stripW: number): { w: number; h: number } {
  if (o.type === "sticker") return { w: o.size * stripW, h: o.size * stripW };
  const m = measureText(o, stripW);
  return { w: m.w, h: m.h };
}

export function drawOverlay(ctx: CanvasRenderingContext2D, o: Overlay, W: number, H: number) {
  const cx = o.x * W, cy = o.y * H;
  if (o.type === "sticker") {
    drawSprite(ctx, o.spriteId, cx, cy, o.size * W, o.rotation);
    return;
  }
  const m = measureText(o, W);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((o.rotation * Math.PI) / 180);
  ctx.font = fontString(o.font, m.px);
  ctx.textBaseline = "middle";
  ctx.textAlign = o.align;
  ctx.lineJoin = "round";
  const ax = o.align === "left" ? -m.w / 2 + m.px * 0.15 : o.align === "right" ? m.w / 2 - m.px * 0.15 : 0;
  m.lines.forEach((line, i) => {
    const y = -m.h / 2 + m.px * 0.05 + (i + 0.5) * m.px * LINE_HEIGHT;
    if (o.outline) {
      ctx.lineWidth = m.px * 0.2;
      ctx.strokeStyle = isDark(o.color) ? "#FFFFFF" : "#34243F";
      ctx.strokeText(line, ax, y);
    }
    ctx.fillStyle = o.color;
    ctx.fillText(line, ax, y);
  });
  ctx.restore();
}

function isDark(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return true;
  const n = parseInt(m[1], 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l < 140;
}
