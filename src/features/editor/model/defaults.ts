import { formatStripDate, uid } from "@/lib/utils";
import type {
  Composition,
  LayoutSpec,
  Overlay,
  PhotoAdjust,
  SlotComposition,
  StripStyle,
} from "./types";
import { slotCount } from "./layout";

export const BRAND = {
  pink: "#FFB8D2",
  softPink: "#FFE0EC",
  lavender: "#CDBBFF",
  babyBlue: "#BDE5FF",
  cream: "#FFF6E9",
  plum: "#34243F",
  white: "#FFFFFF",
} as const;

export const defaultAdjust = (): PhotoAdjust => ({
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
  flipX: false,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  filter: "original",
  border: { width: 0, color: BRAND.white, radius: 0 },
});

export const defaultStyle = (): StripStyle => ({
  background: { color: BRAND.softPink, pattern: "dots", patternColor: BRAND.pink },
  frame: { style: "solid", color: BRAND.plum, width: 6 },
  spacing: 16,
  caption: "Flushii",
  captionFont: "fredoka",
  captionColor: BRAND.plum,
  showDate: true,
  dateText: formatStripDate(),
});

export const emptySlots = (n: number): SlotComposition[] =>
  Array.from({ length: n }, () => ({ assetId: null, adjust: defaultAdjust() }));

export function createComposition(
  templateId: string,
  layout: LayoutSpec,
  style: StripStyle = defaultStyle(),
  overlays: Overlay[] = [],
): Composition {
  return {
    version: 1,
    templateId,
    layout,
    style,
    slots: emptySlots(slotCount(layout)),
    overlays: overlays.map((o) => ({ ...o, id: uid("ov") })),
  };
}

export const isSlotFilled = (s: SlotComposition) => s.assetId !== null;
export const filledCount = (c: Composition) => c.slots.filter(isSlotFilled).length;
