import { getWebApp } from "./session";

let enabled = true;
export const setHapticsEnabled = (v: boolean) => { enabled = v; };

function fallback(ms: number) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try { navigator.vibrate(ms); } catch { /* ignore */ }
  }
}

export const haptic = {
  select() {
    if (!enabled) return;
    const h = getWebApp()?.HapticFeedback;
    if (h) h.selectionChanged(); else fallback(6);
  },
  impact(style: "light" | "medium" | "heavy" | "rigid" | "soft" = "light") {
    if (!enabled) return;
    const h = getWebApp()?.HapticFeedback;
    if (h) h.impactOccurred(style); else fallback(style === "heavy" ? 30 : 12);
  },
  notify(type: "success" | "error" | "warning") {
    if (!enabled) return;
    const h = getWebApp()?.HapticFeedback;
    if (h) h.notificationOccurred(type); else fallback(type === "error" ? 40 : 18);
  },
};
