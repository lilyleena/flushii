import { create } from "zustand";
import type { Asset } from "@/features/editor/assets";

/**
 * In-memory photo holder for group booths. Photos exist ONLY here (Blobs + object URLs in this tab).
 * The host's tab holds every participant's photo; a participant's tab holds just their own.
 * Nothing is written to localStorage / IndexedDB / the server. A reload empties it.
 */
export interface HeldPhoto { blob: Blob; asset: Asset }

interface State {
  byToken: Record<string, Record<number, HeldPhoto>>;
  hold: (token: string, index: number, p: HeldPhoto) => void;
  drop: (token: string, index: number) => void;
  clear: (token?: string) => void;
}

const revoke = (p?: HeldPhoto) => { if (p) URL.revokeObjectURL(p.asset.url); };

export const useMemoryPhotos = create<State>((set, get) => ({
  byToken: {},
  hold: (token, index, p) => {
    revoke(get().byToken[token]?.[index]);
    set((s) => ({ byToken: { ...s.byToken, [token]: { ...s.byToken[token], [index]: p } } }));
  },
  drop: (token, index) => {
    revoke(get().byToken[token]?.[index]);
    set((s) => {
      const cur = { ...s.byToken[token] };
      delete cur[index];
      return { byToken: { ...s.byToken, [token]: cur } };
    });
  },
  clear: (token) => {
    const all = get().byToken;
    for (const t of token ? [token] : Object.keys(all)) Object.values(all[t] ?? {}).forEach(revoke);
    set({ byToken: token ? Object.fromEntries(Object.entries(all).filter(([k]) => k !== token)) : {} });
  },
}));
