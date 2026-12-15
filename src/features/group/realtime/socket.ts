import { authHeader } from "@/features/telegram/session";
import type { SessionDTO } from "@/lib/types";

export type SocketStatus = "connecting" | "open" | "closed";
export interface SignalMessage { from: string; data: unknown }

interface Handlers {
  onState: (s: SessionDTO) => void;
  onSignal: (m: SignalMessage) => void;
  onStatus: (s: SocketStatus) => void;
  onSignalFailed?: (to: string) => void;
}

/** WebSocket client with auth handshake and automatic reconnect. Carries session state + WebRTC signalling only. */
export class SessionSocket {
  private ws: WebSocket | null = null;
  private closed = false;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  status: SocketStatus = "connecting";
  host = false;

  constructor(private token: string, private h: Handlers) {}

  connect() {
    if (this.closed || typeof WebSocket === "undefined") return;
    this.setStatus("connecting");
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(this.token)}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      const a = authHeader();
      if (a) ws.send(JSON.stringify({ t: "auth", authorization: a }));
      if (this.host) ws.send(JSON.stringify({ t: "hello", host: true }));
      this.setStatus("open");
    };
    ws.onmessage = (e) => {
      let m: { t: string; session?: SessionDTO; from?: string; data?: unknown; to?: string };
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.t === "state" && m.session) this.h.onState(m.session);
      else if (m.t === "signal" && m.from) this.h.onSignal({ from: m.from, data: m.data });
      else if (m.t === "signal-failed") this.h.onSignalFailed?.(m.to ?? "host");
    };
    ws.onclose = () => {
      this.setStatus("closed");
      if (this.closed) return;
      const delay = Math.min(8000, 500 * 2 ** this.retry++);
      this.timer = setTimeout(() => this.connect(), delay);
    };
    ws.onerror = () => ws.close();
  }

  /** announce this tab as the host's photo receiver */
  becomeHost() {
    this.host = true;
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "hello", host: true }));
  }

  /** `to` = participant pid (host → guest) or "host" (guest → host) */
  signal(to: string, data: unknown): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ t: "signal", to, data }));
    return true;
  }

  get isOpen() { return this.ws?.readyState === WebSocket.OPEN; }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }

  private setStatus(s: SocketStatus) {
    this.status = s;
    this.h.onStatus(s);
  }
}
