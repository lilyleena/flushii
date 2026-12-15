import type { IncomingMessage } from "node:http";
import type { WebSocket } from "ws";
import type { UserRecord } from "./db";
import { userFromAuthHeader } from "./auth";
import { onSessionEvent } from "./events";
import { setHostConnections } from "./presence";
import { db } from "./db";
import { endSession, pidFor, viewSession } from "./sessions";

/**
 * WebSocket coordination for group sessions (attached to the HTTP server in server.ts at /ws).
 *  - pushes personalised session state whenever it changes
 *  - tracks whether the host's browser is online (it holds the photos)
 *  - relays WebRTC signalling (SDP/ICE) between a participant and the host. Signalling only: photo bytes
 *    travel over the WebRTC DataChannel and are never seen by this server.
 */

interface Conn {
  ws: WebSocket;
  token: string;
  user: UserRecord | null;
  host: boolean;
}

const g = globalThis as unknown as { __flushiiConns?: Map<string, Set<Conn>>; __flushiiTimers?: Map<string, NodeJS.Timeout>; __flushiiRtStarted?: boolean };
const conns = (g.__flushiiConns ??= new Map<string, Set<Conn>>());
const graceTimers = (g.__flushiiTimers ??= new Map<string, NodeJS.Timeout>());
const hostSeen = new Set<string>();

export const HOST_GRACE_MS = Number(process.env.HOST_GRACE_MS ?? 120_000);
const MAX_SIGNAL_BYTES = 32 * 1024;

const send = (c: Conn, msg: unknown) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };

function pushState(token: string) {
  const rec = db().sessions.get(token);
  const set = conns.get(token);
  if (!rec || !set) return;
  for (const c of set) send(c, { t: "state", session: viewSession(rec, c.user) });
}

function hostCount(token: string) {
  const rec = db().sessions.get(token);
  if (!rec) return 0;
  let n = 0;
  for (const c of conns.get(token) ?? []) if (c.host && c.user?.id === rec.creatorId) n++;
  return n;
}

function refreshPresence(token: string) {
  const n = hostCount(token);
  setHostConnections(token, n);
  const rec = db().sessions.get(token);
  if (!rec) return;
  const t = graceTimers.get(token);
  if (n > 0 && t) { clearTimeout(t); graceTimers.delete(token); }
  if (n > 0) hostSeen.add(token);
  // host left (closed the tab / lost memory): end the temporary session after a grace period
  if (n === 0 && !t && hostSeen.has(token) && !rec.closedAt) {
    graceTimers.set(token, setTimeout(() => {
      graceTimers.delete(token);
      const r = db().sessions.get(token);
      if (r && hostCount(token) === 0) endSession(r, "owner-left");
    }, HOST_GRACE_MS));
  }
  pushState(token);
}

function startBus() {
  if (g.__flushiiRtStarted) return;
  g.__flushiiRtStarted = true;
  onSessionEvent((e) => pushState(e.token));
}

export function attachSocket(ws: WebSocket, req: IncomingMessage) {
  startBus();
  const url = new URL(req.url ?? "", "http://x");
  const token = url.searchParams.get("token") ?? "";
  const rec = db().sessions.get(token);
  if (!rec) { ws.close(4404, "unknown session"); return; }
  const conn: Conn = { ws, token, user: null, host: false };
  let set = conns.get(token);
  if (!set) conns.set(token, (set = new Set()));
  set.add(conn);
  let alive = true;
  ws.on("pong", () => { alive = true; });
  const ping = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 25_000);

  // unauthenticated viewers still get public state
  send(conn, { t: "state", session: viewSession(rec, null) });

  ws.on("message", (raw) => {
    if (raw.toString().length > MAX_SIGNAL_BYTES + 512) return;
    let m: { t?: string; authorization?: string; host?: boolean; to?: string; data?: unknown };
    try { m = JSON.parse(raw.toString()); } catch { return; }
    const r = db().sessions.get(token);
    if (!r) return;

    if (m.t === "auth") {
      try { conn.user = userFromAuthHeader(m.authorization ?? null); }
      catch { send(conn, { t: "error", code: "UNAUTHORIZED" }); conn.user = null; }
      send(conn, { t: "state", session: viewSession(r, conn.user) });
      return;
    }
    if (!conn.user) return;
    if (m.t === "hello") {
      conn.host = !!m.host && conn.user.id === r.creatorId;
      refreshPresence(token);
      return;
    }
    if (m.t === "signal") {
      if (!r.participants.some((p) => p.userId === conn.user!.id)) return;
      if (JSON.stringify(m.data ?? null).length > MAX_SIGNAL_BYTES) return;
      const isHost = conn.user.id === r.creatorId;
      const from = pidFor(token, conn.user.id);
      const targets = [...(conns.get(token) ?? [])].filter((c) => {
        if (!c.user) return false;
        if (isHost) return pidFor(token, c.user.id) === m.to && c.user.id !== r.creatorId;
        return c.host && c.user.id === r.creatorId;
      });
      for (const c of targets) send(c, { t: "signal", from, data: m.data });
      if (!targets.length) send(conn, { t: "signal-failed", to: m.to ?? "host" });
    }
  });

  ws.on("close", () => {
    clearInterval(ping);
    set!.delete(conn);
    if (!set!.size) conns.delete(token);
    refreshPresence(token);
  });
}
