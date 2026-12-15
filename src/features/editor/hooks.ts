"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Asset } from "./assets";
import { getDrawable, hasDrawable, loadRemoteAsset } from "./assets";
import { ensureFonts } from "./render/fonts";

/** Makes sure every referenced asset has a decoded image and re-renders when they arrive. */
export function useAssetImages(assets: Record<string, Asset>, ids: (string | null)[]): number {
  const [version, setVersion] = useState(0);
  const key = ids.filter(Boolean).join(",");
  useEffect(() => {
    let alive = true;
    for (const id of ids) {
      if (!id || hasDrawable(id)) continue;
      const a = assets[id];
      if (a && id.startsWith("remote:")) {
        loadRemoteAsset(a.url).then(() => alive && setVersion((v) => v + 1)).catch(() => undefined);
      }
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, assets]);
  return version + ids.filter((i) => i && hasDrawable(i)).length * 1000;
}

export function useFontsReady(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => alive && setV(1));
    return () => { alive = false; };
  }, []);
  return v;
}

export function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    setW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export const lookup = (id: string) => getDrawable(id);
export const useStable = <T,>(v: T): T => useMemo(() => v, [v]);

export function useElementSize<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const r = el.getBoundingClientRect();
    setSize({ w: r.width, h: r.height });
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}
