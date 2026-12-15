import type { SessionSocket } from "./socket";
import { sniffImageBlob } from "./sniff";

/**
 * Peer-to-peer photo transfer over a WebRTC DataChannel. The server only relays SDP/ICE signalling.
 * Protocol on the channel (text frames = JSON control, binary frames = photo chunks):
 *   guest → host: {type:"photo", slot, size, mime}  <chunks…>  {type:"end"}
 *   host → guest: {type:"ack", slot} | {type:"nack", reason}
 */

export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const CHUNK = 16 * 1024;

export class TransferError extends Error {
  constructor(public code: "no-signal" | "connect" | "timeout" | "rejected" | "channel" | "unsupported", message: string) {
    super(message);
    this.name = "TransferError";
  }
}

export function iceServers(): RTCIceServer[] {
  try {
    const raw = process.env.NEXT_PUBLIC_ICE_SERVERS;
    if (raw) return JSON.parse(raw) as RTCIceServer[];
  } catch { /* fall through */ }
  return [{ urls: "stun:stun.l.google.com:19302" }];
}

type Signal = { kind: "offer" | "answer"; sdp: string } | { kind: "ice"; candidate: RTCIceCandidateInit };

/* ------------------------------------------------------------------ guest */

export type SignalListener = (from: string, data: unknown) => void;

export async function sendPhotoToHost(
  socket: SessionSocket,
  addSignalListener: (fn: SignalListener) => () => void,
  blob: Blob,
  slot: number,
  opts: { connectTimeoutMs?: number; ackTimeoutMs?: number } = {},
): Promise<void> {
  if (typeof RTCPeerConnection === "undefined") throw new TransferError("unsupported", "This browser can't send photos directly to the host.");
  if (blob.size > MAX_PHOTO_BYTES) throw new TransferError("rejected", "That photo is too large (max 6 MB).");
  const mime = (await sniffImageBlob(blob)) ?? blob.type;
  let pc: RTCPeerConnection;
  try { pc = new RTCPeerConnection({ iceServers: iceServers() }); }
  catch { throw new TransferError("unsupported", "This device can't open a direct connection to the host."); }
  const dc = pc.createDataChannel("photo", { ordered: true });
  dc.binaryType = "arraybuffer";
  const pending: RTCIceCandidateInit[] = [];
  let haveRemote = false;
  const cleanup: (() => void)[] = [];
  const finish = () => { cleanup.forEach((f) => f()); try { dc.close(); } catch { /* */ } try { pc.close(); } catch { /* */ } };

  try {
    pc.onicecandidate = (e) => { if (e.candidate) socket.signal("host", { kind: "ice", candidate: e.candidate.toJSON() } satisfies Signal); };
    cleanup.push(addSignalListener(async (_from, data) => {
      const s = data as Signal;
      try {
        if (s.kind === "answer") {
          await pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
          haveRemote = true;
          for (const c of pending.splice(0)) await pc.addIceCandidate(c);
        } else if (s.kind === "ice") {
          if (haveRemote) await pc.addIceCandidate(s.candidate); else pending.push(s.candidate);
        }
      } catch { /* a bad candidate shouldn't kill the transfer */ }
    }));

    const opened = new Promise<void>((res, rej) => {
      dc.onopen = () => res();
      dc.onerror = () => rej(new TransferError("channel", "The connection to the host dropped."));
      pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") rej(new TransferError("connect", "Couldn't reach the host's device.")); };
    });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (!socket.signal("host", { kind: "offer", sdp: offer.sdp! } satisfies Signal))
      throw new TransferError("no-signal", "You're offline from the booth. Check your connection and retry.");
    await withTimeout(opened, opts.connectTimeoutMs ?? 15_000, new TransferError("connect", "The host's device didn't answer. Is the host still in the booth?"));

    const reply = new Promise<void>((res, rej) => {
      dc.onmessage = (e) => {
        if (typeof e.data !== "string") return;
        const m = JSON.parse(e.data) as { type: string; reason?: string };
        if (m.type === "ack") res();
        else if (m.type === "nack") rej(new TransferError("rejected", m.reason ?? "The host couldn't accept the photo."));
      };
      dc.onclose = () => rej(new TransferError("channel", "The connection closed before the host confirmed."));
    });
    reply.catch(() => undefined);

    dc.send(JSON.stringify({ type: "photo", slot, size: blob.size, mime }));
    const buf = await blob.arrayBuffer();
    dc.bufferedAmountLowThreshold = 256 * 1024;
    for (let off = 0; off < buf.byteLength; off += CHUNK) {
      if (dc.bufferedAmount > 1024 * 1024) await new Promise<void>((r) => { dc.onbufferedamountlow = () => r(); });
      dc.send(buf.slice(off, off + CHUNK));
    }
    dc.send(JSON.stringify({ type: "end" }));
    await withTimeout(reply, opts.ackTimeoutMs ?? 20_000, new TransferError("timeout", "The host didn't confirm the photo in time."));
  } finally {
    finish();
  }
}

/* ------------------------------------------------------------------- host */

export interface IncomingPhoto { pid: string; slot: number; blob: Blob }
export type AcceptResult = { ok: true } | { ok: false; reason: string };

/** Host side: answers offers from participants and reassembles photos in memory. */
export class HostReceiver {
  private peers = new Map<string, RTCPeerConnection>();
  constructor(private socket: SessionSocket, private onPhoto: (p: IncomingPhoto) => Promise<AcceptResult>) {}

  async handleSignal(from: string, data: unknown) {
    if (typeof RTCPeerConnection === "undefined") return;
    const s = data as Signal;
    if (s.kind === "offer") {
      this.peers.get(from)?.close();
      const pc = new RTCPeerConnection({ iceServers: iceServers() });
      this.peers.set(from, pc);
      const queued: RTCIceCandidateInit[] = [];
      (pc as RTCPeerConnection & { _q?: RTCIceCandidateInit[] })._q = queued;
      pc.onicecandidate = (e) => { if (e.candidate) this.socket.signal(from, { kind: "ice", candidate: e.candidate.toJSON() } satisfies Signal); };
      pc.ondatachannel = (e) => this.receive(from, e.channel);
      pc.onconnectionstatechange = () => { if (["failed", "closed", "disconnected"].includes(pc.connectionState) && this.peers.get(from) === pc) this.peers.delete(from); };
      await pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
      for (const c of queued.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.socket.signal(from, { kind: "answer", sdp: answer.sdp! } satisfies Signal);
    } else if (s.kind === "ice") {
      const pc = this.peers.get(from);
      if (!pc) return;
      if (pc.remoteDescription) await pc.addIceCandidate(s.candidate).catch(() => undefined);
      else (pc as RTCPeerConnection & { _q?: RTCIceCandidateInit[] })._q?.push(s.candidate);
    }
  }

  private receive(pid: string, dc: RTCDataChannel) {
    dc.binaryType = "arraybuffer";
    let meta: { slot: number; size: number; mime: string } | null = null;
    let chunks: ArrayBuffer[] = [];
    let got = 0;
    const nack = (reason: string) => { try { dc.send(JSON.stringify({ type: "nack", reason })); } catch { /* */ } };
    dc.onmessage = async (e) => {
      if (typeof e.data !== "string") {
        if (!meta) return;
        got += (e.data as ArrayBuffer).byteLength;
        if (got > MAX_PHOTO_BYTES || got > meta.size) { meta = null; chunks = []; nack("Photo is larger than announced."); return; }
        chunks.push(e.data as ArrayBuffer);
        return;
      }
      const m = JSON.parse(e.data) as { type: string; slot?: number; size?: number; mime?: string };
      if (m.type === "photo") {
        if (typeof m.slot !== "number" || typeof m.size !== "number" || m.size > MAX_PHOTO_BYTES) return nack("Photo is too large.");
        meta = { slot: m.slot, size: m.size, mime: m.mime ?? "" };
        chunks = []; got = 0;
      } else if (m.type === "end" && meta) {
        const cur = meta; meta = null;
        if (got !== cur.size) return nack("Photo arrived incomplete. Please retry.");
        const blob = new Blob(chunks, { type: cur.mime });
        chunks = [];
        const r = await this.onPhoto({ pid, slot: cur.slot, blob }).catch(() => ({ ok: false as const, reason: "The host couldn't process the photo." }));
        if (r.ok) dc.send(JSON.stringify({ type: "ack", slot: cur.slot })); else nack(r.reason);
      }
    };
  }

  close() {
    this.peers.forEach((p) => p.close());
    this.peers.clear();
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, err: Error): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(err), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}
