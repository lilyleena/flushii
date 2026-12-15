"use client";
import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Loader } from "@/components/ui/Pixel";
import { toast } from "@/components/ui/Toast";
import { getDrawable, importImage, type Asset } from "@/features/editor/assets";
import { PhotoAdjustControls } from "@/features/editor/components/PhotoAdjustControls";
import { defaultAdjust } from "@/features/editor/model/defaults";
import type { PhotoAdjust } from "@/features/editor/model/types";
import { bakeSlotBlob } from "@/features/editor/render/bake";
import { clampPan, renderSlotPhoto } from "@/features/editor/render/photo";
import { useBackHandler } from "@/features/telegram/chrome-hooks";
import { errorMessage } from "@/services/http";

interface Props {
  blob: Blob;
  aspect: number;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
}

/** Frame, filter and tweak a photo before it goes into a shared slot. Edits are baked on confirm. */
export function PhotoPrep({ blob, aspect, busy, error, onCancel, onConfirm }: Props) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const [adjust, setAdjust] = useState<PhotoAdjust>(defaultAdjust());
  const [baking, setBaking] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ panX: 0, panY: 0, x: 0, y: 0, zoom: 1, dist: 0 });
  useBackHandler(onCancel);

  useEffect(() => {
    let alive = true;
    importImage(blob, { maxEdge: 1800 }).then(({ asset }) => alive && setAsset(asset)).catch((e) => { toast.error(errorMessage(e)); onCancel(); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  useEffect(() => {
    const c = canvasRef.current, wrap = wrapRef.current;
    if (!c || !asset || !wrap) return;
    const img = getDrawable(asset.id);
    if (!img) return;
    const w = Math.round(wrap.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    const h = Math.round(w / aspect);
    c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(renderSlotPhoto(asset.id, img, adjust, w, h), 0, 0);
  }, [asset, adjust, aspect]);

  const patch = (p: Partial<PhotoAdjust>) => setAdjust((a) => ({ ...a, ...p }));
  const clampNext = (next: PhotoAdjust) => asset ? { ...next, ...clampPan(asset.width, asset.height, aspect, next) } : next;
  const dist = () => { const p = [...pointers.current.values()]; return p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0; };

  async function confirm() {
    if (!asset) return;
    setBaking(true);
    try { onConfirm(await bakeSlotBlob(asset.id, adjust, aspect)); }
    catch (e) { toast.error(errorMessage(e)); }
    finally { setBaking(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-paper" role="dialog" aria-modal="true" aria-label="Frame your photo" data-testid="photo-prep">
      <div className="flex h-full w-full max-w-[480px] flex-col" style={{ paddingTop: "calc(var(--sat) + var(--csat) + 8px)" }}>
        <div className="flex items-center justify-between px-4 pb-2">
          <Button variant="ghost" size="icon" aria-label="Cancel" onClick={onCancel}><X className="h-6 w-6" /></Button>
          <h2 className="font-display text-xl font-semibold">Frame your photo</h2>
          <span className="w-12" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {!asset ? <Loader label="Opening photo" /> : (
            <div className="space-y-4">
              <div ref={wrapRef} className="chunky overflow-hidden rounded-xl bg-tint" style={{ touchAction: "none" }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                  gesture.current = { panX: adjust.panX, panY: adjust.panY, x: e.clientX, y: e.clientY, zoom: adjust.zoom, dist: dist() };
                }}
                onPointerMove={(e) => {
                  if (!pointers.current.has(e.pointerId)) return;
                  pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                  const r = e.currentTarget.getBoundingClientRect();
                  if (pointers.current.size >= 2) {
                    if (!gesture.current.dist) { gesture.current.dist = dist(); gesture.current.zoom = adjust.zoom; }
                    setAdjust((a) => clampNext({ ...a, zoom: Math.min(4, Math.max(1, gesture.current.zoom * (dist() / gesture.current.dist))) }));
                    return;
                  }
                  setAdjust((a) => clampNext({ ...a, panX: gesture.current.panX + (e.clientX - gesture.current.x) / r.width, panY: gesture.current.panY + (e.clientY - gesture.current.y) / r.height }));
                }}
                onPointerUp={(e) => { pointers.current.delete(e.pointerId); gesture.current.dist = 0; }}
                onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
              >
                <canvas ref={canvasRef} className="block w-full" style={{ aspectRatio: String(aspect) }} data-testid="prep-canvas" aria-label="Photo preview. Drag to reposition." role="img" />
              </div>
              <p className="text-center text-sm text-muted">Drag to reposition. Pinch or use the slider to zoom.</p>
              <PhotoAdjustControls adjust={adjust} onChange={patch} assetId={asset.id} drawable={getDrawable(asset.id)!} aspect={aspect} imgW={asset.width} imgH={asset.height} borders={false} />
            </div>
          )}
        </div>
        <div className="border-t-2 border-line bg-paper px-4 pt-3" style={{ paddingBottom: "calc(var(--sab) + 12px)" }}>
          {error && <p role="alert" data-testid="send-error" className="mb-2 rounded-xl bg-soft-pink p-2.5 text-center text-sm font-semibold text-plum">{error}</p>}
          <Button size="lg" block onClick={confirm} loading={busy || baking} disabled={!asset} data-testid="prep-confirm"><Check className="h-5 w-5" />{error ? "Try sending again" : "Send my photo"}</Button>
        </div>
      </div>
    </div>
  );
}
