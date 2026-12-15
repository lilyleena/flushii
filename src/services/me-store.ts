import { create } from "zustand";
import { setHapticsEnabled } from "@/features/telegram/haptics";
import { DEFAULT_PREFS, type MeDTO, type Preferences } from "@/lib/types";
import { meApi } from "./api";

interface MeState {
  me: MeDTO | null;
  prefs: Preferences;
  loading: boolean;
  load: () => Promise<void>;
  updatePrefs: (patch: Partial<Preferences>) => Promise<void>;
}

export const useMeStore = create<MeState>((set, get) => ({
  me: null,
  prefs: DEFAULT_PREFS,
  loading: false,
  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const me = await meApi.get();
      setHapticsEnabled(me.prefs.haptics);
      set({ me, prefs: me.prefs });
    } catch {
      /* surfaced elsewhere (auth banner); defaults remain */
    } finally {
      set({ loading: false });
    }
  },
  updatePrefs: async (patch) => {
    const prev = get().prefs;
    const next = { ...prev, ...patch };
    set({ prefs: next });
    if (patch.haptics !== undefined) setHapticsEnabled(patch.haptics);
    try {
      const me = await meApi.updatePrefs(patch);
      set({ me, prefs: me.prefs });
    } catch (e) {
      set({ prefs: prev });
      throw e;
    }
  },
}));
