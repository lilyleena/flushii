/**
 * The composition model is the single source of truth for a photo strip.
 * Both the editor preview and the exporter render it through `renderComposition`,
 * so what you see is what you export. Original images are never mutated: slots only
 * reference an asset id and carry non-destructive adjustments.
 */

export type FilterId =
  | "original"
  | "vintage"
  | "retro"
  | "warm"
  | "cool"
  | "soft-pink"
  | "lavender-dream"
  | "film"
  | "bw"
  | "polaroid";

export interface PhotoBorder {
  /** logical units (strip is ~550 units wide) */
  width: number;
  color: string;
  radius: number;
}

export interface PhotoAdjust {
  zoom: number; // 1..4
  panX: number; // fraction of slot width, clamped by renderer
  panY: number; // fraction of slot height
  rotation: number; // degrees
  flipX: boolean;
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  filter: FilterId;
  border: PhotoBorder;
}

export interface SlotComposition {
  assetId: string | null;
  adjust: PhotoAdjust;
}

export type PatternId =
  | "none"
  | "dots"
  | "gingham"
  | "stripes"
  | "checker"
  | "stars"
  | "hearts"
  | "grid";

export type FrameStyle = "none" | "solid" | "dashed" | "pixel" | "double" | "scallop";

export type FontId = "fredoka" | "pixel" | "script" | "nunito";

export interface StripStyle {
  background: { color: string; pattern: PatternId; patternColor: string };
  frame: { style: FrameStyle; color: string; width: number };
  spacing: number; // gap between photos, logical units
  caption: string;
  captionFont: FontId;
  captionColor: string;
  showDate: boolean;
  dateText: string;
}

export interface StickerOverlay {
  id: string;
  type: "sticker";
  spriteId: string;
  /** center, fraction of strip width/height */
  x: number;
  y: number;
  /** fraction of strip width */
  size: number;
  rotation: number;
}

export type TextAlign = "left" | "center" | "right";

export interface TextOverlay {
  id: string;
  type: "text";
  text: string;
  font: FontId;
  color: string;
  /** font size as fraction of strip width */
  size: number;
  align: TextAlign;
  outline: boolean;
  x: number;
  y: number;
  rotation: number;
}

export type Overlay = StickerOverlay | TextOverlay;

export interface LayoutSpec {
  cols: number;
  rows: number;
  /** photo width / height */
  aspect: number;
}

export interface Composition {
  version: 1;
  templateId: string;
  layout: LayoutSpec;
  style: StripStyle;
  slots: SlotComposition[];
  overlays: Overlay[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StripLayout {
  width: number;
  height: number;
  slotRects: Rect[];
  footer: Rect;
}

export type ExportFormat = "strip" | "story" | "square" | "portrait";
export type ImageType = "png" | "jpeg";
