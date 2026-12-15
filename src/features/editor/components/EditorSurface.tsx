"use client";
import { X } from "lucide-react";
import { useCallback, useRef } from "react";
import { clamp } from "@/lib/utils";
import { haptic } from "@/features/telegram/haptics";
import { getDrawable } from "../assets";
import { useFontsReady } from "../hooks";
import { computeLayout } from "../model/layout";
import type { Overlay } from "../model/types";
import { overlayBox } from "../render/overlays";
import { clampPan } from "../render/photo";
import { useBoothStore } from "../store/booth-store";
import { StripCanvas } from "./StripCanvas";

interface Props {
  /** tapped an empty slot */
  onAddPhoto: (index: number) => void;
}

const pct = (n: number) => `${n * 100}%`;

/** Canvas preview + DOM interaction layer (slot framing, sticker/text drag/resize/rotate). */
export function EditorSurface({ onAddPhoto }: Props) {
  const composition = useBoothStore((s) => s.composition);
  const assets = useBoothStore((s) => s.assets);
  const selection = useBoothStore((s) => s.selection);
  const select = useBoothStore((s) => s.select);
  const setTool = useBoothStore((s) => s.setTool);
  const updateAdjust = useBoothStore((s) => s.updateAdjust);
  const updateOverlay = useBoothStore((s) => s.updateOverlay);
  const removeOverlay = useBoothStore((s) => s.removeOverlay);
  useFontsReady();

  const layerRef = useRef<HTMLDivElement>(null);
  const layout = computeLayout(composition.layout, composition.style.spacing);
  const getRect = useCallback(() => layerRef.current!.getBoundingClientRect(), []);

  return (
    <StripCanvas composition={composition} assets={assets} placeholders className="shadow-[0_8px_0_rgba(52,36,63,0.15)]">
      <div ref={layerRef} className="absolute inset-0" data-testid="editor-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
        {composition.slots.map((slot, i) => (
          <SlotHit
            key={i}
            index={i}
            rect={layout.slotRects[i]}
            W={layout.width}
            H={layout.height}
            selected={selection?.kind === "slot" && selection.index === i}
            hasPhoto={!!slot.assetId}
            getRect={getRect}
            onSelect={() => { select({ kind: "slot", index: i }); setTool("photo"); }}
            onEmpty={() => onAddPhoto(i)}
            onPan={(panX, panY) => {
              const a = slot.assetId ? assets[slot.assetId] : null;
              const c = a ? clampPan(a.width, a.height, layout.slotRects[i].w / layout.slotRects[i].h, { ...slot.adjust, panX, panY }) : { panX, panY };
              updateAdjust(i, c);
            }}
            onZoom={(zoom) => {
              const a = slot.assetId ? assets[slot.assetId] : null;
              const next = { ...slot.adjust, zoom: clamp(zoom, 1, 4) };
              const c = a ? clampPan(a.width, a.height, layout.slotRects[i].w / layout.slotRects[i].h, next) : { panX: 0, panY: 0 };
              updateAdjust(i, { zoom: next.zoom, ...c });
            }}
            adjust={slot.adjust}
          />
        ))}
        {composition.overlays.map((o) => (
          <OverlayBox
            key={o.id}
            o={o}
            W={layout.width}
            H={layout.height}
            selected={selection?.kind === "overlay" && selection.id === o.id}
            getRect={getRect}
            onSelect={() => { select({ kind: "overlay", id: o.id }); setTool(o.type === "text" ? "text" : "stickers"); }}
            onChange={(p) => updateOverlay(o.id, p)}
            onDelete={() => { haptic.impact("medium"); removeOverlay(o.id); }}
          />
        ))}
      </div>
    </StripCanvas>
  );
}

interface SlotHitProps {
  index: number;
  rect: { x: number; y: number; w: number; h: number };
  W: number;
  H: number;
  selected: boolean;
  hasPhoto: boolean;
  adjust: { panX: number; panY: number; zoom: number };
  getRect: () => DOMRect;
  onSelect: () => void;
  onEmpty: () => void;
  onPan: (x: number, y: number) => void;
  onZoom: (z: number) => void;
}

function SlotHit({ index, rect, W, H, selected, hasPhoto, adjust, getRect, onSelect, onEmpty, onPan, onZoom }: SlotHitProps) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ panX: 0, panY: 0, x: 0, y: 0, zoom: 1, dist: 0 });
  const moved = useRef(false);

  const dist = () => {
    const p = [...pointers.current.values()];
    return p.length >= 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={hasPhoto ? `Photo ${index + 1}${selected ? " (selected). Drag to reposition" : ""}` : `Add photo ${index + 1}`}
      aria-pressed={selected}
      data-testid={`slot-${index}`}
      className="absolute rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-lavender"
      style={{
        left: pct(rect.x / W), top: pct(rect.y / H), width: pct(rect.w / W), height: pct(rect.h / H),
        touchAction: selected && hasPhoto ? "none" : "auto",
        boxShadow: selected ? "0 0 0 3px #fff, 0 0 0 6px #ff7aa8" : undefined,
        cursor: hasPhoto ? (selected ? "grab" : "pointer") : "pointer",
      }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (hasPhoto) onSelect(); else onEmpty(); } }}
      onPointerDown={(e) => {
        e.stopPropagation();
        moved.current = false;
        if (!hasPhoto) return;
        if (!selected) { onSelect(); return; }
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        start.current = { panX: adjust.panX, panY: adjust.panY, x: e.clientX, y: e.clientY, zoom: adjust.zoom, dist: dist() };
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const box = getRect();
        const sw = (rect.w / W) * box.width, sh = (rect.h / H) * box.height;
        if (pointers.current.size >= 2) {
          if (!start.current.dist) { start.current.dist = dist(); start.current.zoom = adjust.zoom; }
          onZoom(start.current.zoom * (dist() / start.current.dist));
          moved.current = true;
          return;
        }
        const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved.current = true;
        onPan(start.current.panX + dx / sw, start.current.panY + dy / sh);
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        start.current.dist = 0;
        if (pointers.current.size === 1) {
          const p = [...pointers.current.values()][0];
          start.current.x = p.x; start.current.y = p.y; start.current.panX = adjust.panX; start.current.panY = adjust.panY;
        }
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onClick={() => { if (!hasPhoto) { onSelect(); onEmpty(); } }}
      onWheel={(e) => { if (selected && hasPhoto) onZoom(adjust.zoom - e.deltaY * 0.002); }}
    />
  );
}

interface OverlayBoxProps {
  o: Overlay;
  W: number;
  H: number;
  selected: boolean;
  getRect: () => DOMRect;
  onSelect: () => void;
  onChange: (patch: Partial<Overlay>) => void;
  onDelete: () => void;
}

function OverlayBox({ o, W, H, selected, getRect, onSelect, onChange, onDelete }: OverlayBoxProps) {
  const box = overlayBox(o, W);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const handle = useRef<{ cx: number; cy: number; d0: number; a0: number; size0: number; rot0: number } | null>(null);

  const label = o.type === "sticker" ? `Sticker ${o.spriteId}` : `Text: ${o.text}`;
  const minSize = o.type === "sticker" ? 0.05 : 0.03;
  const maxSize = o.type === "sticker" ? 0.9 : 0.3;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      data-testid={`overlay-${o.type}`}
      data-overlay-id={o.id}
      className="absolute touch-none outline-none"
      style={{
        left: pct(o.x), top: pct(o.y), width: pct(box.w / W), height: pct(box.h / H),
        transform: `translate(-50%,-50%) rotate(${o.rotation}deg)`,
        cursor: "grab",
        outline: selected ? "2.5px dashed #ff7aa8" : "none",
        outlineOffset: 3,
        zIndex: selected ? 5 : 1,
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 0.03 : 0.01;
        const m: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (m[e.key]) { e.preventDefault(); onChange({ x: clamp(o.x + m[e.key][0], 0, 1), y: clamp(o.y + m[e.key][1], 0, 1) }); }
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onDelete(); }
        else if (e.key === "Enter") onSelect();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const r = getRect();
        onChange({
          x: clamp(drag.current.ox + (e.clientX - drag.current.sx) / r.width, 0, 1),
          y: clamp(drag.current.oy + (e.clientY - drag.current.sy) / r.height, 0, 1),
        });
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      {selected && (
        <>
          <button
            type="button"
            aria-label="Delete"
            data-testid="overlay-delete"
            className="absolute -left-4 -top-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-[#ff8a8a] text-plum"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
          >
            <X className="h-4 w-4" />
          </button>
          <span
            role="slider"
            aria-label="Resize and rotate"
            aria-valuenow={Math.round(o.size * 100)}
            data-testid="overlay-handle"
            className="absolute -bottom-4 -right-4 flex h-8 w-8 cursor-nwse-resize items-center justify-center rounded-full border-2 border-ink bg-lavender touch-none"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const r = getRect();
              const cx = r.left + o.x * r.width, cy = r.top + o.y * r.height;
              handle.current = { cx, cy, d0: Math.hypot(e.clientX - cx, e.clientY - cy) || 1, a0: Math.atan2(e.clientY - cy, e.clientX - cx), size0: o.size, rot0: o.rotation };
            }}
            onPointerMove={(e) => {
              const h = handle.current;
              if (!h) return;
              const d = Math.hypot(e.clientX - h.cx, e.clientY - h.cy);
              let rot = h.rot0 + ((Math.atan2(e.clientY - h.cy, e.clientX - h.cx) - h.a0) * 180) / Math.PI;
              rot = ((rot + 540) % 360) - 180;
              const snapped = Math.round(rot / 15) * 15;
              if (Math.abs(rot - snapped) < 3) rot = snapped;
              onChange({ size: clamp(h.size0 * (d / h.d0), minSize, maxSize), rotation: Math.round(rot * 10) / 10 });
            }}
            onPointerUp={() => { handle.current = null; }}
            onPointerCancel={() => { handle.current = null; }}
          >
            <span className="block h-2.5 w-2.5 rounded-sm bg-plum" />
          </span>
        </>
      )}
    </div>
  );
}

export { getDrawable };
