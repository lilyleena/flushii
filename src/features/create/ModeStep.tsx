"use client";
import { motion } from "framer-motion";
import { Users, User } from "lucide-react";
import { PixelIcon } from "@/components/ui/Pixel";
import { haptic } from "@/features/telegram/haptics";
import type { BoothMode } from "@/features/editor/store/booth-store";
import { cn } from "@/lib/utils";

const MODES: { id: BoothMode; title: string; body: string; icon: typeof User; sprites: string[]; tone: string }[] = [
  { id: "solo", title: "Solo Booth", body: "Snap or upload your own photos and style the strip.", icon: User, sprites: ["camera", "face-happy"], tone: "bg-soft-pink" },
  { id: "group", title: "Group Booth", body: "Invite friends to fill the empty slots. Memories, together.", icon: Users, sprites: ["bunny", "cat", "bear"], tone: "bg-lavender" },
];

export function ModeStep({ onPick }: { onPick: (m: BoothMode) => void }) {
  return (
    <div className="space-y-4 pt-1" data-testid="step-mode">
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">Who&apos;s in the booth?</h2>
        <p className="mt-1 text-muted">Pick how you want to make your strip.</p>
      </div>
      {MODES.map((m, i) => (
        <motion.button
          key={m.id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 * i }}
          onClick={() => { haptic.impact("medium"); onPick(m.id); }}
          data-testid={`mode-${m.id}`}
          className={cn("chunky flex w-full items-center gap-4 rounded-3xl p-5 text-left transition-transform active:translate-y-[3px]", m.tone)}
        >
          <div className="flex w-20 shrink-0 flex-wrap items-center justify-center gap-1">
            {m.sprites.map((s) => <PixelIcon key={s} name={s} size={m.sprites.length > 2 ? 30 : 38} />)}
          </div>
          <div>
            <div className="flex items-center gap-2 font-display text-2xl font-bold"><m.icon className="h-5 w-5" />{m.title}</div>
            <p className="mt-1 text-[15px] leading-snug text-plum/80 [html[data-theme=dark]_&]:text-plum">{m.body}</p>
          </div>
        </motion.button>
      ))}
    </div>
  );
}
