import { caveat, fredoka, nunito, pixelify } from "@/lib/fonts";
import type { FontId } from "../model/types";

export const FONT_FAMILY: Record<FontId, string> = {
  fredoka: fredoka.style.fontFamily,
  nunito: nunito.style.fontFamily,
  pixel: pixelify.style.fontFamily,
  script: caveat.style.fontFamily,
};

export const FONT_WEIGHT: Record<FontId, number> = {
  fredoka: 600,
  nunito: 800,
  pixel: 600,
  script: 700,
};

export const FONT_LABEL: Record<FontId, string> = {
  fredoka: "Bubbly",
  nunito: "Clean",
  pixel: "Pixel",
  script: "Handwritten",
};

export const FONT_IDS = Object.keys(FONT_FAMILY) as FontId[];

export const fontString = (id: FontId, px: number) =>
  `${FONT_WEIGHT[id]} ${px}px ${FONT_FAMILY[id]}`;

let loading: Promise<void> | null = null;
/** Canvas needs fonts to be loaded explicitly; resolves once every editor font is ready. */
export function ensureFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  if (!loading) {
    loading = Promise.all(FONT_IDS.map((id) => document.fonts.load(fontString(id, 32), "Aa1")))
      .then(() => undefined)
      .catch(() => undefined);
  }
  return loading;
}
