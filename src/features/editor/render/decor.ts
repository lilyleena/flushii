import { drawSprite } from "../stickers/sprites";
import type { PatternId, StripStyle } from "../model/types";

export function drawBackground(ctx: CanvasRenderingContext2D, W: number, H: number, bg: StripStyle["background"]) {
  ctx.fillStyle = bg.color;
  ctx.fillRect(0, 0, W, H);
  const pc = bg.patternColor;
  drawPattern(ctx, W, H, bg.pattern, pc);
}

function drawPattern(ctx: CanvasRenderingContext2D, W: number, H: number, p: PatternId, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  switch (p) {
    case "dots": {
      ctx.globalAlpha = 0.55;
      const step = 26;
      for (let y = 0, row = 0; y < H + step; y += step, row++)
        for (let x = (row % 2) * (step / 2); x < W + step; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    }
    case "gingham": {
      ctx.globalAlpha = 0.4;
      const s = 28;
      for (let y = 0; y < H; y += s * 2) ctx.fillRect(0, y, W, s);
      for (let x = 0; x < W; x += s * 2) ctx.fillRect(x, 0, s, H);
      break;
    }
    case "stripes": {
      ctx.globalAlpha = 0.6;
      for (let x = -H; x < W; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, H); ctx.lineTo(x + 18, H); ctx.lineTo(x + 18 + H, 0); ctx.lineTo(x + H, 0);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "checker": {
      ctx.globalAlpha = 0.7;
      const s = 24;
      for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) if (((x / s) + (y / s)) % 2 === 0) ctx.fillRect(x, y, s, s);
      break;
    }
    case "grid": {
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.5;
      for (let x = 0; x < W; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      break;
    }
    case "stars":
    case "hearts": {
      const id = p === "stars" ? "star-yellow" : "heart-pink";
      const step = 58;
      for (let y = 20, row = 0; y < H + step; y += step, row++)
        for (let x = 20 + (row % 2) * (step / 2); x < W + step; x += step)
          drawSprite(ctx, id, x, y, 22, 0, color, 0.75);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export function drawFrame(ctx: CanvasRenderingContext2D, W: number, H: number, f: StripStyle["frame"]) {
  if (f.style === "none" || f.width <= 0) return;
  const w = f.width;
  ctx.save();
  ctx.strokeStyle = f.color;
  ctx.fillStyle = f.color;
  switch (f.style) {
    case "solid":
      ctx.lineWidth = w * 2;
      ctx.strokeRect(0, 0, W, H);
      break;
    case "dashed":
      ctx.lineWidth = w;
      ctx.setLineDash([w * 2.2, w * 1.6]);
      ctx.strokeRect(w * 1.5, w * 1.5, W - w * 3, H - w * 3);
      break;
    case "double":
      ctx.lineWidth = w / 2.2;
      ctx.strokeRect(w * 0.35, w * 0.35, W - w * 0.7, H - w * 0.7);
      ctx.strokeRect(w * 1.6, w * 1.6, W - w * 3.2, H - w * 3.2);
      break;
    case "pixel": {
      const b = w;
      ctx.fillRect(b, 0, W - 2 * b, b);
      ctx.fillRect(b, H - b, W - 2 * b, b);
      ctx.fillRect(0, b, b, H - 2 * b);
      ctx.fillRect(W - b, b, b, H - 2 * b);
      for (const [x, y] of [[b, b], [W - 2 * b, b], [b, H - 2 * b], [W - 2 * b, H - 2 * b]]) ctx.fillRect(x, y, b, b);
      break;
    }
    case "scallop": {
      const r = w;
      const step = r * 1.7;
      for (let x = r; x < W; x += step) { circle(ctx, x, 0, r); circle(ctx, x, H, r); }
      for (let y = r; y < H; y += step) { circle(ctx, 0, y, r); circle(ctx, W, y, r); }
      break;
    }
  }
  ctx.restore();
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (rr <= 0) { ctx.rect(x, y, w, h); return; }
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
