"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setHapticsEnabled } from "./haptics";
import { useChromeStore } from "./chrome-store";
import { MOCK_USERS, getWebApp, isMockAllowed, setAuthState } from "./session";
import type { TgUser, TgWebApp } from "./types";

export type TgMode = "telegram" | "mock" | "none";

interface TgContextValue {
  mode: TgMode;
  user: TgUser | null;
  webApp: TgWebApp | null;
  startParam: string | null;
  setMockUser: (key: string) => void;
}

const Ctx = createContext<TgContextValue>({ mode: "none", user: null, webApp: null, startParam: null, setMockUser: () => undefined });
export const useTelegram = () => useContext(Ctx);

const SCRIPT = "https://telegram.org/js/telegram-web-app.js";

function looksLikeTelegram(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.location.hash.includes("tgWebAppData") ||
    !!sessionStorage.getItem("__telegram__initParams") ||
    !!window.Telegram?.WebApp?.initData
  );
}

function loadScript(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (window.Telegram?.WebApp) return resolve();
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    const done = () => resolve();
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
    setTimeout(done, timeoutMs);
  });
}

function pickMockUser(): TgUser {
  const custom = sessionStorage.getItem("flushii.mockUserJson");
  if (custom) {
    try { const u = JSON.parse(custom) as TgUser; if (typeof u.id === "number" && u.first_name) return u; } catch { /* ignore */ }
  }
  const params = new URLSearchParams(window.location.search);
  const q = params.get("mockUser");
  if (q && MOCK_USERS[q]) sessionStorage.setItem("flushii.mockUser", q);
  const key = sessionStorage.getItem("flushii.mockUser") ?? "mia";
  return MOCK_USERS[key] ?? MOCK_USERS.mia;
}

function applyTheme(wa: TgWebApp | null) {
  const scheme = wa?.colorScheme ?? "light";
  document.documentElement.dataset.theme = scheme;
  if (wa) {
    const bg = scheme === "dark" ? "#241830" : "#FFF6E9";
    wa.setHeaderColor?.(bg);
    wa.setBackgroundColor?.(bg);
    wa.setBottomBarColor?.(bg);
  }
}

export function TelegramProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState<TgContextValue>({ mode: "none", user: null, webApp: null, startParam: null, setMockUser: () => undefined });
  const routed = useRef(false);

  const setMockUser = useCallback((key: string) => {
    if (!MOCK_USERS[key]) return;
    sessionStorage.setItem("flushii.mockUser", key);
    window.location.reload();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (looksLikeTelegram()) await loadScript(6000);
      if (cancelled) return;
      const wa = getWebApp();
      if (wa) {
        wa.ready();
        wa.expand();
        wa.disableVerticalSwipes?.();
        applyTheme(wa);
        const user = wa.initDataUnsafe.user ?? null;
        setAuthState({ mode: "telegram", initData: wa.initData, user });
        const startParam = wa.initDataUnsafe.start_param ?? null;
        setValue({ mode: "telegram", user, webApp: wa, startParam, setMockUser });
      } else if (isMockAllowed()) {
        const user = pickMockUser();
        setAuthState({ mode: "mock", initData: "", user });
        applyTheme(null);
        setValue({ mode: "mock", user, webApp: null, startParam: null, setMockUser });
      } else {
        setAuthState({ mode: "none", initData: "", user: null });
        setValue({ mode: "none", user: null, webApp: null, startParam: null, setMockUser });
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [setMockUser]);

  // Deep link: t.me/bot/app?startapp=join_<token>
  useEffect(() => {
    if (!ready || routed.current || !value.startParam) return;
    const m = /^join_([A-Za-z0-9_-]{8,})$/.exec(value.startParam);
    if (m) {
      routed.current = true;
      router.replace(`/join/${m[1]}`);
    }
  }, [ready, value.startParam, router]);

  // Sync BackButton / MainButton / theme / viewport events with the chrome store.
  useEffect(() => {
    const wa = value.webApp;
    if (!wa) return;
    const onBack = () => {
      const top = useChromeStore.getState().backStack.at(-1);
      top?.fn();
    };
    wa.BackButton.onClick(onBack);
    let mainCb: (() => void) | null = null;
    const unsub = useChromeStore.subscribe((s, prev) => {
      const top = s.backStack.at(-1);
      if (top) wa.BackButton.show(); else wa.BackButton.hide();
      if (s.main !== prev.main) {
        if (mainCb) { wa.MainButton.offClick(mainCb); mainCb = null; }
        if (!s.main) { wa.MainButton.hideProgress(); wa.MainButton.hide(); return; }
        const m = s.main;
        mainCb = () => { if (!m.disabled && !m.loading) m.onClick(); };
        wa.MainButton.onClick(mainCb);
        wa.MainButton.setParams({
          text: m.text,
          color: "#FFB8D2",
          text_color: "#34243F",
          is_active: !m.disabled,
          is_visible: true,
        });
        if (m.loading) wa.MainButton.showProgress(false); else wa.MainButton.hideProgress();
      }
    });
    const onTheme = () => applyTheme(wa);
    wa.onEvent("themeChanged", onTheme);
    return () => {
      unsub();
      wa.BackButton.offClick(onBack);
      wa.offEvent("themeChanged", onTheme);
      if (mainCb) wa.MainButton.offClick(mainCb);
    };
  }, [value.webApp]);

  useEffect(() => { setHapticsEnabled(true); }, []);

  const memo = useMemo(() => value, [value]);
  if (!ready) return <SplashLoader />;
  return <Ctx.Provider value={memo}>{children}</Ctx.Provider>;
}

function SplashLoader() {
  return (
    <div className="flex h-dvh items-center justify-center bg-paper" role="status" aria-label="Loading Flushii">
      <div className="font-pixel text-2xl text-ink anim-blink">flushii…</div>
    </div>
  );
}
