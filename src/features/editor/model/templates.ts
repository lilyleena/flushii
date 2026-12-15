import { BRAND, defaultStyle } from "./defaults";
import type { LayoutSpec, StickerOverlay, StripStyle, TextOverlay } from "./types";

export type OverlayInit = Omit<StickerOverlay, "id"> | Omit<TextOverlay, "id">;

export interface Template {
  id: string;
  name: string;
  blurb: string;
  collection: "classic" | "seasonal" | "pop";
  layout: LayoutSpec;
  style: Partial<StripStyle>;
  overlays: OverlayInit[];
}

export interface LayoutOption {
  id: string;
  label: string;
  hint: string;
  layout: LayoutSpec;
}

/** Layouts the user can pick in step 2. "custom" is configured with cols/rows pickers. */
export const LAYOUTS: LayoutOption[] = [
  { id: "strip-2", label: "2 photos", hint: "Quick duo", layout: { cols: 1, rows: 2, aspect: 4 / 3 } },
  { id: "strip-3", label: "3 photos", hint: "Mini classic", layout: { cols: 1, rows: 3, aspect: 4 / 3 } },
  { id: "strip-4", label: "4 photos", hint: "The original", layout: { cols: 1, rows: 4, aspect: 4 / 3 } },
  { id: "grid-6", label: "6 photos", hint: "Big grid", layout: { cols: 2, rows: 3, aspect: 1 } },
];

export const CUSTOM_LIMITS = { cols: [1, 3], rows: [1, 4] } as const;

const s = (o: Partial<StripStyle>): Partial<StripStyle> => o;

export const TEMPLATES: Template[] = [
  {
    id: "pink-pop",
    name: "Pink Pop",
    blurb: "The classic sweet strip",
    collection: "classic",
    layout: LAYOUTS[2].layout,
    style: s({}),
    overlays: [
      { type: "sticker", spriteId: "heart-pink", x: 0.86, y: 0.07, size: 0.15, rotation: 14 },
      { type: "sticker", spriteId: "sparkle-yellow", x: 0.12, y: 0.95, size: 0.12, rotation: 0 },
    ],
  },
  {
    id: "lavender-dream",
    name: "Lavender Dream",
    blurb: "Soft clouds & stars",
    collection: "classic",
    layout: LAYOUTS[1].layout,
    style: s({
      background: { color: BRAND.lavender, pattern: "stars", patternColor: "#FFFFFF" },
      frame: { style: "pixel", color: BRAND.plum, width: 8 },
    }),
    overlays: [
      { type: "sticker", spriteId: "cloud", x: 0.14, y: 0.06, size: 0.2, rotation: -6 },
      { type: "sticker", spriteId: "star-yellow", x: 0.88, y: 0.9, size: 0.14, rotation: 10 },
    ],
  },
  {
    id: "baby-blue-gingham",
    name: "Picnic Day",
    blurb: "Gingham & daisies",
    collection: "classic",
    layout: LAYOUTS[2].layout,
    style: s({
      background: { color: BRAND.babyBlue, pattern: "gingham", patternColor: "#FFFFFF" },
      frame: { style: "dashed", color: BRAND.plum, width: 5 },
      caption: "Picnic day",
    }),
    overlays: [
      { type: "sticker", spriteId: "daisy", x: 0.88, y: 0.06, size: 0.15, rotation: 0 },
      { type: "sticker", spriteId: "bear", x: 0.13, y: 0.95, size: 0.14, rotation: -8 },
    ],
  },
  {
    id: "retro-cam",
    name: "Retro Cam",
    blurb: "Cream, checker & film",
    collection: "classic",
    layout: LAYOUTS[0].layout,
    style: s({
      background: { color: BRAND.cream, pattern: "checker", patternColor: "#FFE9D2" },
      frame: { style: "double", color: BRAND.plum, width: 8 },
      captionFont: "pixel",
      caption: "SNAP!",
    }),
    overlays: [{ type: "sticker", spriteId: "camera", x: 0.87, y: 0.93, size: 0.15, rotation: 8 }],
  },
  {
    id: "bestie-grid",
    name: "Bestie Grid",
    blurb: "Six smiles, one page",
    collection: "pop",
    layout: LAYOUTS[3].layout,
    style: s({
      background: { color: BRAND.pink, pattern: "hearts", patternColor: "#FFFFFF" },
      frame: { style: "scallop", color: "#FFFFFF", width: 9 },
      caption: "Besties Forever",
    }),
    overlays: [
      { type: "sticker", spriteId: "bow-lavender", x: 0.5, y: 0.02, size: 0.18, rotation: 0 },
    ],
  },
  {
    id: "valentine",
    name: "Valentine",
    blurb: "Hearts everywhere",
    collection: "seasonal",
    layout: LAYOUTS[1].layout,
    style: s({
      background: { color: "#FF9EBF", pattern: "hearts", patternColor: BRAND.softPink },
      frame: { style: "solid", color: BRAND.plum, width: 6 },
      caption: "Love You!",
      captionColor: BRAND.plum,
    }),
    overlays: [
      { type: "sticker", spriteId: "heart-red", x: 0.12, y: 0.07, size: 0.16, rotation: -12 },
      { type: "sticker", spriteId: "heart-lavender", x: 0.9, y: 0.93, size: 0.14, rotation: 12 },
    ],
  },
  {
    id: "winter-snow",
    name: "Snow Day",
    blurb: "Winter memories",
    collection: "seasonal",
    layout: LAYOUTS[2].layout,
    style: s({
      background: { color: "#A9D8FF", pattern: "dots", patternColor: "#FFFFFF" },
      frame: { style: "pixel", color: BRAND.plum, width: 8 },
      caption: "December Memories",
    }),
    overlays: [
      { type: "sticker", spriteId: "snowflake", x: 0.12, y: 0.06, size: 0.14, rotation: 0 },
      { type: "sticker", spriteId: "snowman", x: 0.87, y: 0.94, size: 0.16, rotation: 6 },
    ],
  },
  {
    id: "spooky-cute",
    name: "Spooky Cute",
    blurb: "Boo! but make it kawaii",
    collection: "seasonal",
    layout: LAYOUTS[1].layout,
    style: s({
      background: { color: "#FFC58A", pattern: "stripes", patternColor: "#FFB067" },
      frame: { style: "dashed", color: BRAND.plum, width: 6 },
      caption: "Boo!",
      captionFont: "pixel",
    }),
    overlays: [
      { type: "sticker", spriteId: "ghost", x: 0.87, y: 0.07, size: 0.17, rotation: 8 },
      { type: "sticker", spriteId: "pumpkin", x: 0.13, y: 0.94, size: 0.16, rotation: -8 },
    ],
  },
];

export function getTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function buildTemplateStyle(t: Template): StripStyle {
  return { ...defaultStyle(), ...t.style };
}

export const COLLECTIONS = [
  { id: "classic", label: "Classics" },
  { id: "pop", label: "Pop" },
  { id: "seasonal", label: "Seasonal" },
] as const;
