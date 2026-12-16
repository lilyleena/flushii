import { create } from "zustand";

/** The image currently shown in the in-app "save to phone" screen. Memory only. */
export const useSaveStore = create<{
  item: { blob: Blob; filename: string } | null;
  open: (blob: Blob, filename: string) => void;
  close: () => void;
}>((set) => ({
  item: null,
  open: (blob, filename) => set({ item: { blob, filename } }),
  close: () => set({ item: null }),
}));
