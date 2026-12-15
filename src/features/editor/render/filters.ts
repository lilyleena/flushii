import type { FilterId, PhotoAdjust } from "../model/types";

interface Look {
  sat: number;
  con: number;
  bri: number;
  sepia: number;
  tint?: [number, number, number, number];
  shift?: [number, number, number];
  fade: number;
  vignette: number;
  grain: number;
}

const L = (o: Partial<Look>): Look => ({
  sat: 1, con: 0, bri: 0, sepia: 0, fade: 0, vignette: 0, grain: 0, ...o,
});

export const FILTERS: { id: FilterId; label: string; look: Look }[] = [
  { id: "original", label: "Original", look: L({}) },
  { id: "vintage", label: "Vintage", look: L({ sat: 0.8, con: 0.05, sepia: 0.35, fade: 0.35, vignette: 0.25, shift: [8, 2, -8] }) },
  { id: "retro", label: "Retro", look: L({ sat: 1.25, con: 0.18, sepia: 0.15, tint: [255, 120, 60, 0.08], vignette: 0.2, grain: 0.06 }) },
  { id: "warm", label: "Warm", look: L({ sat: 1.1, bri: 0.04, shift: [18, 6, -14] }) },
  { id: "cool", label: "Cool", look: L({ sat: 1.05, shift: [-14, 2, 18] }) },
  { id: "soft-pink", label: "Soft Pink", look: L({ sat: 0.95, bri: 0.08, con: -0.08, tint: [255, 184, 210, 0.22], fade: 0.12 }) },
  { id: "lavender-dream", label: "Lavender", look: L({ sat: 0.9, bri: 0.06, con: -0.06, tint: [205, 187, 255, 0.28], fade: 0.15 }) },
  { id: "film", label: "Film", look: L({ sat: 0.9, con: 0.12, fade: 0.22, shift: [4, 6, -2], vignette: 0.3, grain: 0.1 }) },
  { id: "bw", label: "B&W", look: L({ sat: 0, con: 0.15, grain: 0.05 }) },
  { id: "polaroid", label: "Polaroid", look: L({ sat: 1.1, con: 0.08, bri: 0.06, sepia: 0.12, fade: 0.2, tint: [255, 235, 200, 0.1], vignette: 0.15 }) },
];

const LOOKS = Object.fromEntries(FILTERS.map((f) => [f.id, f.look])) as Record<FilterId, Look>;

export function hasPixelWork(a: PhotoAdjust): boolean {
  return a.filter !== "original" || a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0;
}

/** Deterministic noise so preview and export grain match. */
function hash(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

const c8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Pixel-based colour pipeline. `ctx.filter` is not supported in WebKit (iOS Telegram),
 * so filters are done by hand to guarantee identical results on every platform.
 */
export function applyColor(img: ImageData, a: PhotoAdjust): void {
  const look = LOOKS[a.filter] ?? LOOKS.original;
  const { data, width, height } = img;
  const ub = a.brightness / 100;
  const uc = 1 + a.contrast / 100;
  const us = 1 + a.saturation / 100;
  const cx = width / 2;
  const cy = height / 2;
  const maxD = Math.hypot(cx, cy);
  const lookCon = 1 + look.con;
  const needVig = look.vignette > 0;

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let r = data[i], g = data[i + 1], b = data[i + 2];

    // look
    r *= 1 + look.bri; g *= 1 + look.bri; b *= 1 + look.bri;
    if (look.con) { r = (r - 128) * lookCon + 128; g = (g - 128) * lookCon + 128; b = (b - 128) * lookCon + 128; }
    let l = 0.299 * r + 0.587 * g + 0.114 * b;
    if (look.sat !== 1) { r = l + (r - l) * look.sat; g = l + (g - l) * look.sat; b = l + (b - l) * look.sat; }
    if (look.sepia) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r += (sr - r) * look.sepia; g += (sg - g) * look.sepia; b += (sb - b) * look.sepia;
    }
    if (look.shift) { r += look.shift[0]; g += look.shift[1]; b += look.shift[2]; }
    if (look.tint) {
      const t = look.tint[3];
      r += (look.tint[0] - r) * t; g += (look.tint[1] - g) * t; b += (look.tint[2] - b) * t;
    }
    if (look.fade) {
      const k = 1 - look.fade * 0.2;
      const lift = look.fade * 48;
      r = r * k + lift; g = g * k + lift; b = b * k + lift;
    }
    if (needVig) {
      const x = p % width, y = (p / width) | 0;
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const f = 1 - look.vignette * d * d * 1.4;
      r *= f; g *= f; b *= f;
    }
    if (look.grain) {
      const n = (hash(p) - 0.5) * look.grain * 255;
      r += n; g += n; b += n;
    }

    // user adjustments
    if (ub) { const m = 1 + ub; r *= m; g *= m; b *= m; }
    if (uc !== 1) { r = (r - 128) * uc + 128; g = (g - 128) * uc + 128; b = (b - 128) * uc + 128; }
    if (us !== 1) {
      l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * us; g = l + (g - l) * us; b = l + (b - l) * us;
    }
    data[i] = c8(r); data[i + 1] = c8(g); data[i + 2] = c8(b);
  }
}
