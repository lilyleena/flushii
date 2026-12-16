"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionDTO } from "@/lib/types";
import { ApiClientError } from "@/services/http";
import { sessionsApi } from "@/services/api";
import { SessionSocket, type SignalMessage } from "./realtime/socket";

export type LiveStatus = "connecting" | "live" | "polling";
export type SignalListener = (from: string, data: unknown) => void;

/**
 * Loads a session over REST, then keeps it live over a WebSocket (state pushes + WebRTC signalling).
 * If the socket is down it falls back to polling the metadata endpoint. `onChange` receives (prev, next).
 */
export function useLiveSession(token: string, onChange?: (prev: SessionDTO, next: SessionDTO) => void) {
  const [session, setSession] = useState<SessionDTO | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const [socket, setSocket] = useState<SessionSocket | null>(null);
  const ref = useRef<SessionDTO | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const listeners = useRef(new Set<SignalListener>());

  const apply = useCallback((next: SessionDTO) => {
    const prev = ref.current;
    ref.current = next;
    setSession(next);
    setError(null);
    if (prev) cb.current?.(prev, next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await sessionsApi.get(token));
    } catch (e) {
      if (e instanceof ApiClientError) setError(e);
    }
  }, [token, apply]);

  const addSignalListener = useCallback((fn: SignalListener) => {
    listeners.current.add(fn);
    return () => { listeners.current.delete(fn); };
  }, []);

  useEffect(() => {
    let alive = true;
    let poll: ReturnType<typeof setInterval> | null = null;
    void refresh();

    const startPolling = () => { if (!poll) poll = setInterval(() => void refresh(), 4000); };
    const stopPolling = () => { if (poll) { clearInterval(poll); poll = null; } };

    const sock = new SessionSocket(token, {
      onState: (s) => { if (alive) apply(s); },
      onSignal: (m: SignalMessage) => listeners.current.forEach((fn) => fn(m.from, m.data)),
      onSignalFailed: () => listeners.current.forEach((fn) => fn("server", { kind: "failed" })),
      onStatus: (st) => {
        if (!alive) return;
        if (st === "open") { setStatus("live"); stopPolling(); }
        else if (st === "closed") { setStatus("polling"); startPolling(); }
        else setStatus("connecting");
      },
    });
    sock.connect();
    setSocket(sock);
    if (typeof WebSocket === "undefined") startPolling();

    const onVis = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      sock.close();
      stopPolling();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [token, refresh, apply]);

  return { session, error, status, refresh, apply, socket, addSignalListener };
}
