import { create } from "zustand";
import { uid } from "@/lib/utils";

/**
 * Temporary gallery: creations live ONLY in this tab's memory (Blobs + object URLs).
 * Nothing is written to localStorage, IndexedDB, cookies or any server. Reloading or closing clears it.
 */
export interface MemoryCreation {
  id: string;
  kind: "solo" | "group";
  title: string;
  format: string;
  type: "png" | "jpeg";
  width: number;
  height: number;
  blob: Blob;
  url: string;
  thumbUrl: string;
  createdAt: string;
  session: { title: string; participants: number } | null;
}

interface State {
  items: MemoryCreation[];
  add: (c: Omit<MemoryCreation, "id" | "url" | "thumbUrl" | "createdAt"> & { thumb: Blob }) => MemoryCreation;
  remove: (id: string) => void;
  clear: () => void;
}

export const useMemoryGallery = create<State>((set, get) => ({
  items: [],
  add: ({ thumb, ...c }) => {
    const item: MemoryCreation = { ...c, id: uid("c"), url: URL.createObjectURL(c.blob), thumbUrl: URL.createObjectURL(thumb), createdAt: new Date().toISOString() };
    set((s) => ({ items: [item, ...s.items] }));
    return item;
  },
  remove: (id) => {
    const it = get().items.find((i) => i.id === id);
    if (it) { URL.revokeObjectURL(it.url); URL.revokeObjectURL(it.thumbUrl); }
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
  },
  clear: () => {
    get().items.forEach((i) => { URL.revokeObjectURL(i.url); URL.revokeObjectURL(i.thumbUrl); });
    set({ items: [] });
  },
}));
