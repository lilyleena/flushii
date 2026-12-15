import { create } from "zustand";

export interface MainActionSpec {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

interface BackEntry { id: number; fn: () => void }

interface ChromeState {
  backStack: BackEntry[];
  main: (MainActionSpec & { id: number }) | null;
  immersive: boolean;
  pushBack: (e: BackEntry) => void;
  removeBack: (id: number) => void;
  setMain: (m: (MainActionSpec & { id: number }) | null) => void;
  removeMain: (id: number) => void;
  setImmersive: (v: boolean) => void;
}

export const useChromeStore = create<ChromeState>((set) => ({
  backStack: [],
  main: null,
  immersive: false,
  pushBack: (e) => set((s) => ({ backStack: [...s.backStack.filter((b) => b.id !== e.id), e] })),
  removeBack: (id) => set((s) => ({ backStack: s.backStack.filter((b) => b.id !== id) })),
  setMain: (main) => set({ main }),
  removeMain: (id) => set((s) => (s.main?.id === id ? { main: null } : s)),
  setImmersive: (immersive) => set({ immersive }),
}));
