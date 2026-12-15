import { EventEmitter } from "node:events";

/**
 * In-process bus: session mutations emit here, the WebSocket layer (lib/server/realtime.ts) pushes fresh
 * state to connected clients. Carries no photo data. Use Redis pub/sub when running several instances.
 */
export type SessionEventType = "joined" | "reserved" | "released" | "completed-slot" | "completed" | "removed" | "closed" | "host";

const g = globalThis as unknown as { __flushiiBus?: EventEmitter };
const bus = (g.__flushiiBus ??= new EventEmitter().setMaxListeners(0));

export function emitSession(token: string, type: SessionEventType) {
  bus.emit("session", { token, type, at: Date.now() });
}

export function onSessionEvent(fn: (e: { token: string; type: SessionEventType; at: number }) => void) {
  bus.on("session", fn);
  return () => bus.off("session", fn);
}
