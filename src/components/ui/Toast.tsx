"use client";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { create } from "zustand";
import { haptic } from "@/features/telegram/haptics";

interface ToastItem { id: number; kind: "success" | "error" | "info"; text: string }
const useToasts = create<{ items: ToastItem[]; push: (t: Omit<ToastItem, "id">) => void; drop: (id: number) => void }>((set) => ({
  items: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((i) => i.id !== id) })), 3600);
  },
  drop: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = {
  success: (text: string) => { haptic.notify("success"); useToasts.getState().push({ kind: "success", text }); },
  error: (text: string) => { haptic.notify("error"); useToasts.getState().push({ kind: "error", text }); },
  info: (text: string) => useToasts.getState().push({ kind: "info", text }),
};

export function Toaster() {
  const items = useToasts((s) => s.items);
  const drop = useToasts((s) => s.drop);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--sat)+var(--csat)+12px)] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite" role="status">
      <AnimatePresence>
        {items.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            onClick={() => drop(t.id)}
            data-testid={`toast-${t.kind}`}
            className="chunky-sm pointer-events-auto flex max-w-[92vw] items-center gap-2 rounded-2xl bg-card px-4 py-3 text-left text-sm font-semibold"
          >
            {t.kind === "success" ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2fae6a]" /> : t.kind === "error" ? <TriangleAlert className="h-5 w-5 shrink-0 text-[#e0475b]" /> : <Info className="h-5 w-5 shrink-0 text-[#6a8cff]" />}
            <span>{t.text}</span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
