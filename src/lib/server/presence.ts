/** Which sessions currently have their host's browser connected (set by realtime.ts). */
const g = globalThis as unknown as { __flushiiHosts?: Map<string, number> };
const hosts = (g.__flushiiHosts ??= new Map<string, number>());

export const isHostOnline = (token: string) => (hosts.get(token) ?? 0) > 0;
export function setHostConnections(token: string, n: number) {
  if (n <= 0) hosts.delete(token);
  else hosts.set(token, n);
}
