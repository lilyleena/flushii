"use client";
import { MotionConfig } from "framer-motion";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { TelegramProvider, useTelegram } from "@/features/telegram/TelegramProvider";
import { useMeStore } from "@/services/me-store";
import { SaveImageOverlay } from "@/features/export/SaveImageOverlay";

function MeLoader() {
  const { mode } = useTelegram();
  const load = useMeStore((s) => s.load);
  useEffect(() => { if (mode !== "none") void load(); }, [mode, load]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <TelegramProvider>
        <MeLoader />
        <AppShell>{children}</AppShell>
        <SaveImageOverlay />
      </TelegramProvider>
    </MotionConfig>
  );
}
