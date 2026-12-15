import { create } from "zustand";
import { uid, formatStripDate } from "@/lib/utils";
import type { Asset } from "../assets";
import { createComposition, defaultAdjust, defaultStyle } from "../model/defaults";
import { LAYOUTS, TEMPLATES, buildTemplateStyle, getTemplate } from "../model/templates";
import type {
  Composition,
  LayoutSpec,
  Overlay,
  PhotoAdjust,
  StripStyle,
  TextOverlay,
} from "../model/types";
import { slotCount } from "../model/layout";

export type BoothMode = "solo" | "group";
export type FlowStep = "mode" | "template" | "photos" | "group" | "style" | "export";
export type Tool = "photo" | "stickers" | "text" | "strip";
export type Selection = { kind: "slot"; index: number } | { kind: "overlay"; id: string } | null;

export interface GroupDraft {
  title: string;
  description: string;
  allowEdits: boolean;
  expiresIn: "never" | "1h" | "24h" | "7d";
}

export interface BoothPrefs {
  defaultFilter?: PhotoAdjust["filter"];
  defaultCaption?: string;
  showDate?: boolean;
}

interface BoothState {
  mode: BoothMode | null;
  step: FlowStep;
  layoutId: string;
  customLayout: { cols: number; rows: number };
  themeId: string;
  composition: Composition;
  assets: Record<string, Asset>;
  selection: Selection;
  tool: Tool;
  group: GroupDraft;
  /** gallery id once this creation was saved, to avoid duplicates */
  savedCreationId: string | null;
  /** set when the composition came from a group session */
  session: { token: string; title: string } | null;
  defaultFilter: PhotoAdjust["filter"];

  reset: () => void;
  setMode: (m: BoothMode) => void;
  setStep: (s: FlowStep) => void;
  chooseLayout: (layoutId: string, custom?: { cols: number; rows: number }) => void;
  chooseTheme: (themeId: string) => void;
  applyTemplate: (templateId: string) => void;

  setSlotAsset: (index: number, asset: Asset | null) => void;
  updateAdjust: (index: number, patch: Partial<PhotoAdjust>) => void;
  applyAdjustToAll: (patch: Partial<PhotoAdjust>) => void;
  updateStyle: (patch: Partial<StripStyle>) => void;

  addSticker: (spriteId: string) => void;
  addText: (text?: string) => void;
  updateOverlay: (id: string, patch: Partial<Overlay>) => void;
  removeOverlay: (id: string) => void;
  select: (s: Selection) => void;
  setTool: (t: Tool) => void;
  setGroup: (patch: Partial<GroupDraft>) => void;
  loadFromSession: (comp: Composition, assets: Asset[], session: { token: string; title: string }) => void;
  markSaved: (id: string | null) => void;
  applyPrefs: (p: BoothPrefs) => void;
}

const resolveLayout = (layoutId: string, custom: { cols: number; rows: number }): LayoutSpec => {
  if (layoutId === "custom") return { cols: custom.cols, rows: custom.rows, aspect: custom.cols === 1 ? 4 / 3 : custom.cols === 2 ? 1 : 1 };
  return (LAYOUTS.find((l) => l.id === layoutId) ?? LAYOUTS[2]).layout;
};

const buildFor = (layoutId: string, custom: { cols: number; rows: number }, themeId: string): Composition => {
  const layout = resolveLayout(layoutId, custom);
  const t = getTemplate(themeId);
  return createComposition(
    `${layoutId}:${themeId}`,
    layout,
    t ? buildTemplateStyle(t) : defaultStyle(),
    t ? (t.overlays as Overlay[]) : [],
  );
};

const initial = () => ({
  mode: null as BoothMode | null,
  step: "mode" as FlowStep,
  layoutId: "strip-4",
  customLayout: { cols: 2, rows: 2 },
  themeId: TEMPLATES[0].id,
  composition: buildFor("strip-4", { cols: 2, rows: 2 }, TEMPLATES[0].id),
  assets: {} as Record<string, Asset>,
  selection: null as Selection,
  tool: "photo" as Tool,
  group: { title: "", description: "", allowEdits: true, expiresIn: "24h" as const },
  savedCreationId: null as string | null,
  session: null as { token: string; title: string } | null,
  defaultFilter: "original" as PhotoAdjust["filter"],
});

/** Re-applies slots from the previous composition so photos survive a layout/theme switch. */
function carrySlots(next: Composition, prev: Composition): Composition {
  const slots = next.slots.map((s, i) => prev.slots[i] ?? s);
  return { ...next, slots };
}

export const useBoothStore = create<BoothState>((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  setMode: (mode) => set({ mode }),
  setStep: (step) => set({ step }),

  chooseLayout: (layoutId, custom) => {
    const s = get();
    const customLayout = custom ?? s.customLayout;
    const next = buildFor(layoutId, customLayout, s.themeId);
    // keep user's current style choices, only swap layout
    const composition: Composition = {
      ...carrySlots(next, s.composition),
      style: s.composition.style,
      overlays: s.composition.overlays,
    };
    set({ layoutId, customLayout, composition, selection: null });
  },

  chooseTheme: (themeId) => {
    const s = get();
    const next = buildFor(s.layoutId, s.customLayout, themeId);
    set({ themeId, composition: carrySlots(next, s.composition), selection: null });
  },

  applyTemplate: (templateId) => {
    const t = getTemplate(templateId);
    if (!t) return;
    const layoutId = LAYOUTS.find((l) => l.layout.cols === t.layout.cols && l.layout.rows === t.layout.rows)?.id ?? "strip-4";
    set({ layoutId, themeId: t.id, composition: buildFor(layoutId, get().customLayout, t.id), selection: null });
  },

  setSlotAsset: (index, asset) =>
    set((s) => {
      const slots = s.composition.slots.map((sl, i) =>
        i === index ? { assetId: asset ? asset.id : null, adjust: { ...defaultAdjust(), filter: s.defaultFilter } } : sl,
      );
      const assets = asset ? { ...s.assets, [asset.id]: asset } : s.assets;
      return { composition: { ...s.composition, slots }, assets, savedCreationId: null };
    }),

  updateAdjust: (index, patch) =>
    set((s) => ({
      composition: {
        ...s.composition,
        slots: s.composition.slots.map((sl, i) => (i === index ? { ...sl, adjust: { ...sl.adjust, ...patch } } : sl)),
      },
      savedCreationId: null,
    })),

  applyAdjustToAll: (patch) =>
    set((s) => ({
      composition: {
        ...s.composition,
        slots: s.composition.slots.map((sl) => ({ ...sl, adjust: { ...sl.adjust, ...patch } })),
      },
      savedCreationId: null,
    })),

  updateStyle: (patch) =>
    set((s) => ({ composition: { ...s.composition, style: { ...s.composition.style, ...patch } }, savedCreationId: null })),

  addSticker: (spriteId) => {
    const o: Overlay = { id: uid("ov"), type: "sticker", spriteId, x: 0.5, y: 0.45, size: 0.2, rotation: 0 };
    set((s) => ({
      composition: { ...s.composition, overlays: [...s.composition.overlays, o] },
      selection: { kind: "overlay", id: o.id },
      savedCreationId: null,
    }));
  },

  addText: (text = "Our Little Moments") => {
    const o: TextOverlay = {
      id: uid("ov"), type: "text", text, font: "fredoka", color: "#34243F", size: 0.085,
      align: "center", outline: true, x: 0.5, y: 0.5, rotation: -4,
    };
    set((s) => ({
      composition: { ...s.composition, overlays: [...s.composition.overlays, o] },
      selection: { kind: "overlay", id: o.id },
      tool: "text",
      savedCreationId: null,
    }));
  },

  updateOverlay: (id, patch) =>
    set((s) => ({
      composition: {
        ...s.composition,
        overlays: s.composition.overlays.map((o) => (o.id === id ? ({ ...o, ...patch } as Overlay) : o)),
      },
      savedCreationId: null,
    })),

  removeOverlay: (id) =>
    set((s) => ({
      composition: { ...s.composition, overlays: s.composition.overlays.filter((o) => o.id !== id) },
      selection: s.selection?.kind === "overlay" && s.selection.id === id ? null : s.selection,
      savedCreationId: null,
    })),

  select: (selection) => set({ selection }),
  setTool: (tool) => set({ tool }),
  setGroup: (patch) => set((s) => ({ group: { ...s.group, ...patch } })),

  loadFromSession: (comp, assets, session) =>
    set({
      mode: "group",
      composition: comp,
      assets: Object.fromEntries(assets.map((a) => [a.id, a])),
      layoutId: "custom",
      customLayout: { cols: comp.layout.cols, rows: comp.layout.rows },
      step: "style",
      selection: null,
      savedCreationId: null,
      session,
    }),

  markSaved: (savedCreationId) => set({ savedCreationId }),

  applyPrefs: (p) =>
    set((s) => {
      // only touch a fresh strip: empty slots and the untouched default caption
      const slots = p.defaultFilter
        ? s.composition.slots.map((sl) => (sl.assetId ? sl : { ...sl, adjust: { ...sl.adjust, filter: p.defaultFilter! } }))
        : s.composition.slots;
      const style = { ...s.composition.style, dateText: formatStripDate() };
      if (p.defaultCaption !== undefined && style.caption === "Flushii") style.caption = p.defaultCaption;
      if (p.showDate !== undefined && !s.composition.slots.some((x) => x.assetId)) style.showDate = p.showDate;
      return { composition: { ...s.composition, slots, style }, defaultFilter: p.defaultFilter ?? s.defaultFilter };
    }),
}));

export { slotCount };
