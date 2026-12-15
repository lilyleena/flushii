import type { CreateSessionInput, MeDTO, Preferences, SessionDTO, SessionListItem } from "@/lib/types";
import { api } from "./http";

/** Metadata-only API. No endpoint accepts or returns photo data. */
export const meApi = {
  get: () => api<MeDTO>("/api/me"),
  updatePrefs: (patch: Partial<Preferences>) => api<MeDTO>("/api/me", { method: "PATCH", json: patch }),
  deleteAll: () => api<{ ok: true }>("/api/me", { method: "DELETE" }),
};

const t = (token: string) => encodeURIComponent(token);

export const sessionsApi = {
  list: () => api<{ sessions: SessionListItem[] }>("/api/sessions").then((r) => r.sessions),
  create: (input: CreateSessionInput) => api<SessionDTO>("/api/sessions", { method: "POST", json: input }),
  get: (token: string) => api<SessionDTO>(`/api/sessions/${t(token)}`),
  join: (token: string) => api<SessionDTO>(`/api/sessions/${t(token)}/join`, { method: "POST" }),
  reserve: (token: string, index: number) => api<SessionDTO>(`/api/sessions/${t(token)}/slots/${index}/reserve`, { method: "POST" }),
  release: (token: string, index: number) => api<SessionDTO>(`/api/sessions/${t(token)}/slots/${index}/reserve`, { method: "DELETE" }),
  /** host only: "I now hold this photo in memory" (pid omitted = the host's own slot) */
  complete: (token: string, index: number, pid?: string) =>
    api<SessionDTO>(`/api/sessions/${t(token)}/slots/${index}/complete`, { method: "POST", json: { pid } }),
  /** host only: which slots' photos are still in this browser's memory */
  held: (token: string, held: number[]) =>
    api<{ lost: number; session: SessionDTO }>(`/api/sessions/${t(token)}/held`, { method: "POST", json: { held } }),
  removePerson: (token: string, pid: string) => api<SessionDTO>(`/api/sessions/${t(token)}/participants/${encodeURIComponent(pid)}`, { method: "DELETE" }),
  close: (token: string) => api<SessionDTO>(`/api/sessions/${t(token)}/close`, { method: "POST" }),
};
