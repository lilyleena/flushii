"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { importImage, type Asset } from "@/features/editor/assets";
import type { SessionDTO } from "@/lib/types";
import { sniffImageBlob } from "./realtime/sniff";
import type { SessionSocket } from "./realtime/socket";
import { fetchPhotosFromHost, type SignalListener } from "./realtime/webrtc";
import type { LiveStatus } from "./useLiveSession";

type Held = Record<number, { rev: string; asset: Asset }>;

/**
 * For a joined friend: the host's own photos, fetched peer-to-peer from the host's browser and kept in
 * memory only. Refetches when the host changes a photo, and retries while the host is unreachable.
 */
export function useOwnerPhotos(
  session: SessionDTO | null,
  status: LiveStatus,
  socket: SessionSocket | null,
  addSignalListener: (fn: SignalListener) => () => void,
): Record<number, Asset> {
  const [photos, setPhotos] = useState<Held>({});
  const ref = useRef(photos);

  const creatorPid = session?.people.find((p) => p.role === "creator")?.pid;
  // "slot|rev" for every photo of the host's that we're entitled to see right now
  const wanted = session?.viewer.role === "participant"
    ? session.slots.filter((s) => s.state === "completed" && s.rev && s.person?.pid === creatorPid).map((s) => `${s.index}|${s.rev}`).join(",")
    : "";
  const online = !!session?.hostOnline && (session.status === "open" || session.status === "complete");

  useEffect(() => {
    if (!socket || status !== "live" || !online || !wanted) return;
    const revs = new Map(wanted.split(",").map((w) => [Number(w.split("|")[0]), w.slice(w.indexOf("|") + 1)]));
    const missing = () => [...revs].some(([i, rev]) => ref.current[i]?.rev !== rev);
    if (!missing()) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = 3000;

    const attempt = async () => {
      try {
        const got = await fetchPhotosFromHost(socket, addSignalListener, ctl.signal);
        const next = { ...ref.current };
        for (const { slot, blob } of got) {
          const rev = revs.get(slot);
          if (!rev || next[slot]?.rev === rev || !(await sniffImageBlob(blob))) continue;
          const { asset } = await importImage(blob, { maxEdge: 1800 });
          if (ctl.signal.aborted) return URL.revokeObjectURL(asset.url);
          if (next[slot]) URL.revokeObjectURL(next[slot].asset.url);
          next[slot] = { rev, asset };
        }
        if (ctl.signal.aborted) return;
        ref.current = next;
        setPhotos(next);
      } catch { /* host busy or unreachable: retried below */ }
      if (ctl.signal.aborted || !missing()) return;
      timer = setTimeout(() => void attempt(), delay);
      delay = Math.min(30_000, delay * 2);
    };
    void attempt();
    return () => { ctl.abort(); clearTimeout(timer); };
  }, [wanted, online, status, socket, addSignalListener]);

  useEffect(() => () => { Object.values(ref.current).forEach((p) => URL.revokeObjectURL(p.asset.url)); }, []);

  return useMemo(() => {
    const out: Record<number, Asset> = {};
    for (const w of wanted ? wanted.split(",") : []) {
      const i = Number(w.split("|")[0]);
      if (photos[i]) out[i] = photos[i].asset; // an older rev stays up until the new one arrives
    }
    return out;
  }, [photos, wanted]);
}
