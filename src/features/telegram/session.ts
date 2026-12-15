import type { TgUser, TgWebApp } from "./types";

/** Module-level auth state read by the API client. Set by TelegramProvider. */
export const MOCK_USERS: Record<string, TgUser> = {
  alice: { id: 1001, first_name: "Alice", last_name: "Rivera", username: "alice_snaps" },
  bob: { id: 1002, first_name: "Bob", username: "bobby_b" },
  charlie: { id: 1003, first_name: "Charlie", username: "charlie_c" },
  david: { id: 1004, first_name: "David" },
  mia: { id: 1000, first_name: "Mia", username: "mia_mock" },
};

interface AuthState {
  mode: "telegram" | "mock" | "none";
  initData: string;
  user: TgUser | null;
}

let state: AuthState = { mode: "none", initData: "", user: null };

export const setAuthState = (s: AuthState) => { state = s; };
export const getAuthState = () => state;

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function authHeader(): string | null {
  if (state.mode === "telegram") return `tma ${state.initData}`;
  if (state.mode === "mock" && state.user) return `dev ${b64url(JSON.stringify(state.user))}`;
  return null;
}

export const isMockAllowed = () =>
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_MOCK === "1";

export function getWebApp(): TgWebApp | null {
  if (typeof window === "undefined") return null;
  const w = window.Telegram?.WebApp;
  return w && w.initData ? w : null;
}

const BOT = process.env.NEXT_PUBLIC_TG_BOT_USERNAME;
const APP = process.env.NEXT_PUBLIC_TG_APP_NAME;

export function inviteLinks(token: string): { web: string; telegram: string | null; preferred: string } {
  const web = `${typeof window === "undefined" ? "" : window.location.origin}/join/${token}`;
  const telegram = BOT ? `https://t.me/${BOT}${APP ? `/${APP}` : ""}?startapp=join_${token}` : null;
  return { web, telegram, preferred: telegram ?? web };
}
