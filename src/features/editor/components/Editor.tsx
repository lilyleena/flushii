"use client";
import { ChevronDown, ChevronUp, Image as ImageIcon, LayoutTemplate, Sticker, Type } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { computeLayout } from "../model/layout";
import { useBoothStore, type Tool } from "../store/booth-store";
import { EditorSurface } from "./EditorSurface";
import { FitBox } from "./FitBox";
import { PhotoTools } from "./PhotoTools";
import { StickerTools } from "./StickerTools";
import { StripTools } from "./StripTools";
import { TextTools } from "./TextTools";

const TABS: { id: Tool; label: string; icon: typeof ImageIcon }[] = [
  { id: "photo", label: "Photo", icon: ImageIcon },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "text", label: "Text", icon: Type },
  { id: "strip", label: "Strip", icon: LayoutTemplate },
];

export function Editor({ onReplacePhoto }: { onReplacePhoto: (index: number) => void }) {
  const tool = useBoothStore((s) => s.tool);
  const setTool = useBoothStore((s) => s.setTool);
  const comp = useBoothStore((s) => s.composition);
  const [open, setOpen] = useState(true);
  const layout = computeLayout(comp.layout, comp.style.spacing);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="editor">
      <div className="min-h-0 flex-1 py-2">
        <FitBox aspect={layout.width / layout.height}>
          <EditorSurface onAddPhoto={onReplacePhoto} />
        </FitBox>
      </div>
      <div className="chunky -mx-4 shrink-0 rounded-t-3xl border-b-0 bg-paper px-4 pt-2 shadow-[0_-4px_0_0_var(--ink)]">
        <div className="flex items-center gap-1" role="tablist" aria-label="Editing tools">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tool === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                data-testid={`tool-${id}`}
                onClick={() => { if (active) setOpen(!open); else { setTool(id); setOpen(true); } }}
                className={cn("flex h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl", active ? "bg-pink text-plum" : "text-muted")}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.6 : 2} />
                <span className="font-pixel text-[11px] leading-none">{label}</span>
              </button>
            );
          })}
          <button onClick={() => setOpen(!open)} aria-label={open ? "Collapse tools" : "Expand tools"} className="flex h-14 w-11 items-center justify-center text-muted">
            {open ? <ChevronDown /> : <ChevronUp />}
          </button>
        </div>
        {open && (
          <div className="max-h-[36dvh] overflow-y-auto overscroll-contain px-0.5 pb-4 pt-3" role="tabpanel">
            {tool === "photo" && <PhotoTools onReplace={onReplacePhoto} />}
            {tool === "stickers" && <StickerTools />}
            {tool === "text" && <TextTools />}
            {tool === "strip" && <StripTools />}
          </div>
        )}
      </div>
    </div>
  );
}
