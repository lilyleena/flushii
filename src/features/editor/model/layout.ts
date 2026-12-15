import type { LayoutSpec, Rect, StripLayout } from "./types";

export const STRIP_PADDING = 36;
export const FOOTER_HEIGHT = 124;

export function photoWidthFor(cols: number): number {
  if (cols <= 1) return 480;
  if (cols === 2) return 272;
  return 184;
}

export function computeLayout(spec: LayoutSpec, spacing: number): StripLayout {
  const pw = photoWidthFor(spec.cols);
  const ph = Math.round(pw / spec.aspect);
  const width = STRIP_PADDING * 2 + spec.cols * pw + (spec.cols - 1) * spacing;
  const gridH = spec.rows * ph + (spec.rows - 1) * spacing;
  const height = STRIP_PADDING + gridH + FOOTER_HEIGHT;
  const slotRects: Rect[] = [];
  for (let r = 0; r < spec.rows; r++) {
    for (let c = 0; c < spec.cols; c++) {
      slotRects.push({
        x: STRIP_PADDING + c * (pw + spacing),
        y: STRIP_PADDING + r * (ph + spacing),
        w: pw,
        h: ph,
      });
    }
  }
  return {
    width,
    height,
    slotRects,
    footer: { x: 0, y: STRIP_PADDING + gridH, w: width, h: FOOTER_HEIGHT },
  };
}

export const slotCount = (spec: LayoutSpec) => spec.cols * spec.rows;
