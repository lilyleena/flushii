"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Asset } from "../assets";
import { lookup, useAssetImages, useElementWidth, useFontsReady } from "../hooks";
import { computeLayout } from "../model/layout";
import type { Composition } from "../model/types";
import { renderComposition, type SlotUiState } from "../render/render";

interface Props {
  composition: Composition;
  assets: Record<string, Asset>;
  placeholders?: boolean;
  slotStates?: SlotUiState[];
  className?: string;
  children?: React.ReactNode;
  testId?: string;
}

/** Renders a composition with the shared renderer. Children are overlaid (interaction layers). */
export function StripCanvas({ composition, assets, placeholders, slotStates, className, children, testId }: Props) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layout = computeLayout(composition.layout, composition.style.spacing);
  const assetVersion = useAssetImages(assets, composition.slots.map((s) => s.assetId));
  const fontsVersion = useFontsReady();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;
    const dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
    const scale = (width * dpr) / layout.width;
    const raf = requestAnimationFrame(() => {
      canvas.width = Math.round(layout.width * scale);
      canvas.height = Math.round(layout.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      renderComposition(ctx, composition, lookup, { scale, placeholders, slotStates });
      canvas.dataset.rendered = String(Date.now());
    });
    return () => cancelAnimationFrame(raf);
  }, [composition, width, layout.width, layout.height, placeholders, slotStates, assetVersion, fontsVersion]);

  return (
    <div
      ref={wrapRef}
      className={cn("relative w-full select-none", className)}
      style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
    >
      <canvas
        ref={canvasRef}
        data-testid={testId ?? "strip-canvas"}
        className="absolute inset-0 h-full w-full"
        aria-label="Photo strip preview"
        role="img"
      />
      {children}
    </div>
  );
}
