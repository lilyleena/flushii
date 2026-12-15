import { create } from "zustand";
import { authHeader } from "@/features/telegram/session";
import type { ApiErrorCode } from "@/lib/types";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode | "NETWORK",
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** Surfaces expired / invalid Telegram sessions globally (banner with a clear next step). */
export const useAuthErrorStore = create<{ error: ApiClientError | null; set: (e: ApiClientError | null) => void }>((set) => ({
  error: null,
  set: (error) => set({ error }),
}));

interface Opts {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  const auth = authHeader();
  if (auth) headers.Authorization = auth;
  let body = opts.body;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method ?? "GET", headers, body, signal: opts.signal, cache: "no-store" });
  } catch (e) {
    if ((e as DOMException).name === "AbortError") throw e;
    throw new ApiClientError(0, "NETWORK", "You seem to be offline. Check your connection and try again.");
  }
  if (!res.ok) {
    let code: ApiErrorCode = "INTERNAL";
    let message = "Something went wrong. Please try again.";
    try {
      const j = await res.json();
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
    } catch { /* non-json */ }
    const err = new ApiClientError(res.status, code, message);
    if (code === "INIT_DATA_EXPIRED" || code === "INIT_DATA_INVALID") useAuthErrorStore.getState().set(err);
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const errorMessage = (e: unknown, fallback = "Something went wrong. Please try again."): string =>
  e instanceof ApiClientError ? e.message : e instanceof Error && e.message ? e.message : fallback;
