import type { SessionSocket } from "./socket";
import { sniffImageBlob } from "./sniff";

/**
 * Peer-to-peer photo transfer over a WebRTC DataChannel. The server only relays SDP/ICE signalling.
 * A guest opens one short-lived connection per operation (`cid` keeps parallel ones apart).
 * Protocol on the channel (text frames = JSON control, binary frames = photo chunks):
 *   send:  guest → host: {type:"photo", slot, size, mime}  <chunks…>  {type:"end"}
 *          host → guest: {type:"ack", slot} | {type:"nack", reason}
 *   fetch: guest → host: {type:"get"}
 *          host → guest: ({type:"photo", slot, size, mime}  <chunks…>  {type:"end"})*  {type:"done"}
 */

export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const CHUNK = 16 * 1024;
const STALL_MS = 20_000;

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

type Signal = { cid: string } & ({ kind: "offer" | "answer"; sdp: string } | { kind: "ice"; candidate: RTCIceCandidateInit });

/** Resolves once the send buffer has room again; rejects if the channel closes or stops draining. */
function waitForDrain(dc: RTCDataChannel): Promise<void> {
  return new Promise((res, rej) => {
    const done = (err?: Error) => {
      clearTimeout(t);
      dc.removeEventListener("bufferedamountlow", low);
      dc.removeEventListener("close", closed);
      if (err) rej(err); else res();
    };
    const low = () => done();
    const closed = () => done(new TransferError("channel", "The connection dropped while sending. Please retry."));
    const t = setTimeout(() => done(new TransferError("timeout", "The connection stalled while sending. Please retry.")), STALL_MS);
    dc.addEventListener("bufferedamountlow", low);
    dc.addEventListener("close", closed);
  });
}

async function sendBlob(dc: RTCDataChannel, blob: Blob, slot: number, mime: string) {
  dc.send(JSON.stringify({ type: "photo", slot, size: blob.size, mime }));
  const buf = await blob.arrayBuffer();
  dc.bufferedAmountLowThreshold = 256 * 1024;
  for (let off = 0; off < buf.byteLength; off += CHUNK) {
    if (dc.bufferedAmount > 1024 * 1024) await waitForDrain(dc);
    dc.send(buf.slice(off, off + CHUNK));
  }
  dc.send(JSON.stringify({ type: "end" }));
}

/* ------------------------------------------------------------------ guest */

export type SignalListener = (from: string, data: unknown) => void;
type AddSignalListener = (fn: SignalListener) => () => void;

/** Opens a DataChannel to the host's browser. The caller must call `close()`. */
async function connectToHost(socket: SessionSocket, addSignalListener: AddSignalListener, timeoutMs: number) {
  if (typeof RTCPeerConnection === "undefined") throw new TransferError("unsupported", "This browser can't send photos directly to the host.");
  let pc: RTCPeerConnection;
  try { pc = new RTCPeerConnection({ iceServers: iceServers() }); }
  catch { throw new TransferError("unsupported", "This device can't open a direct connection to the host."); }
  const cid = Math.random().toString(36).slice(2, 10);
  const dc = pc.createDataChannel("photo", { ordered: true });
  dc.binaryType = "arraybuffer";
  const pending: RTCIceCandidateInit[] = [];
  let haveRemote = false;
  let fail: (e: TransferError) => void = () => undefined;
  const opened = new Promise<void>((res, rej) => {
    fail = rej;
    dc.onopen = () => res();
  });
  opened.catch(() => undefined);
  dc.addEventListener("error", () => fail(new TransferError("channel", "The connection to the host dropped.")));
  pc.onconnectionstatechange = () => {
    if (pc.connectionState !== "failed") return;
    fail(new TransferError("connect", "Couldn't connect to the host's device. Try again with both of you on the same Wi-Fi."));
    dc.close();
  };
  pc.onicecandidate = (e) => { if (e.candidate) socket.signal("host", { cid, kind: "ice", candidate: e.candidate.toJSON() } satisfies Signal); };
  const off = addSignalListener(async (_from, data) => {
    const s = data as Signal | { kind: "failed" };
    if (s.kind === "failed") return fail(new TransferError("no-signal", "The host isn't connected right now. Ask them to open the booth, then retry."));
    if (s.cid !== cid) return;
    try {
      if (s.kind === "answer") {
        await pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
        haveRemote = true;
        for (const c of pending.splice(0)) await pc.addIceCandidate(c);
      } else if (s.kind === "ice") {
        if (haveRemote) await pc.addIceCandidate(s.candidate); else pending.push(s.candidate);
      }
    } catch { /* a bad candidate shouldn't kill the transfer */ }
  });
  const close = () => { off(); try { dc.close(); } catch { /* */ } try { pc.close(); } catch { /* */ } };

  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (!socket.signal("host", { cid, kind: "offer", sdp: offer.sdp! } satisfies Signal))
      throw new TransferError("no-signal", "You're offline from the booth. Check your connection and retry.");
    await withTimeout(opened, timeoutMs, new TransferError("connect", "The host's device didn't answer. Ask them to keep the booth open on their screen, then retry."));
  } catch (e) {
    close();
    throw e;
  }
  return { dc, close };
}

export async function sendPhotoToHost(
  socket: SessionSocket,
  addSignalListener: AddSignalListener,
  blob: Blob,
  slot: number,
  opts: { connectTimeoutMs?: number; ackTimeoutMs?: number } = {},
): Promise<void> {
  if (blob.size > MAX_PHOTO_BYTES) throw new TransferError("rejected", "That photo is too large (max 6 MB).");
  const mime = (await sniffImageBlob(blob)) ?? blob.type;
  const { dc, close } = await connectToHost(socket, addSignalListener, opts.connectTimeoutMs ?? 15_000);
  try {
    const reply = new Promise<void>((res, rej) => {
      dc.onmessage = (e) => {
        if (typeof e.data !== "string") return;
        const m = JSON.parse(e.data) as { type: string; reason?: string };
        if (m.type === "ack") res();
        else if (m.type === "nack") rej(new TransferError("rejected", m.reason ?? "The host couldn't accept the photo."));
      };
      dc.addEventListener("close", () => rej(new TransferError("channel", "The connection closed before the host confirmed.")));
    });
    reply.catch(() => undefined);
    await sendBlob(dc, blob, slot, mime);
    await withTimeout(reply, opts.ackTimeoutMs ?? 20_000, new TransferError("timeout", "The host didn't confirm the photo in time."));
  } finally {
    close();
  }
}

/** Downloads the host's own photos (the ones they put in the strip), straight from their browser. */
export async function fetchPhotosFromHost(
  socket: SessionSocket,
  addSignalListener: AddSignalListener,
  signal: AbortSignal,
): Promise<{ slot: number; blob: Blob }[]> {
  const { dc, close } = await connectToHost(socket, addSignalListener, 15_000);
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise((res, rej) => {
      const out: { slot: number; blob: Blob }[] = [];
      let meta: { slot: number; size: number; mime: string } | null = null;
      let chunks: ArrayBuffer[] = [];
      let got = 0;
      const broken = () => rej(new TransferError("channel", "Couldn't load the host's photo."));
      const arm = () => { clearTimeout(t); t = setTimeout(broken, STALL_MS); };
      if (signal.aborted || dc.readyState !== "open") return broken();
      signal.addEventListener("abort", broken, { once: true });
      dc.addEventListener("close", broken);
      dc.onmessage = (e) => {
        arm();
        if (typeof e.data !== "string") {
          if (!meta) return;
          got += (e.data as ArrayBuffer).byteLength;
          if (got > meta.size) return broken();
          chunks.push(e.data as ArrayBuffer);
          return;
        }
        const m = JSON.parse(e.data) as { type: string; slot: number; size: number; mime: string };
        if (m.type === "photo") {
          if (typeof m.size !== "number" || m.size > MAX_PHOTO_BYTES) return broken();
          meta = { slot: m.slot, size: m.size, mime: m.mime };
          chunks = []; got = 0;
        } else if (m.type === "end" && meta) {
          if (got !== meta.size) return broken();
          out.push({ slot: meta.slot, blob: new Blob(chunks, { type: meta.mime }) });
          meta = null; chunks = [];
        } else if (m.type === "done") res(out);
      };
      arm();
      dc.send(JSON.stringify({ type: "get" }));
    });
  } finally {
    clearTimeout(t);
    close();
  }
}

/* ------------------------------------------------------------------- host */

export interface IncomingPhoto { pid: string; slot: number; blob: Blob }
export type AcceptResult = { ok: true } | { ok: false; reason: string };

/** Host side: answers offers from participants and reassembles photos in memory. */
export class HostReceiver {
  private peers = new Map<string, RTCPeerConnection>();
  constructor(
    private socket: SessionSocket,
    private onPhoto: (p: IncomingPhoto) => Promise<AcceptResult>,
    /** the host's own photos, which joined friends are allowed to see */
    private shared: () => { slot: number; blob: Blob }[],
  ) {}

  async handleSignal(from: string, data: unknown) {
    if (typeof RTCPeerConnection === "undefined") return;
    const s = data as Signal;
    if (s.kind === "offer") {
      const key = `${from}:${s.cid}`;
      this.peers.get(key)?.close();
      const pc = new RTCPeerConnection({ iceServers: iceServers() });
      this.peers.set(key, pc);
      const queued: RTCIceCandidateInit[] = [];
      (pc as RTCPeerConnection & { _q?: RTCIceCandidateInit[] })._q = queued;
      pc.onicecandidate = (e) => { if (e.candidate) this.socket.signal(from, { cid: s.cid, kind: "ice", candidate: e.candidate.toJSON() } satisfies Signal); };
      pc.ondatachannel = (e) => {
        e.channel.addEventListener("close", () => { if (this.peers.get(key) === pc) this.peers.delete(key); pc.close(); });
        this.receive(from, e.channel);
      };
      pc.onconnectionstatechange = () => { if (["failed", "closed", "disconnected"].includes(pc.connectionState) && this.peers.get(key) === pc) this.peers.delete(key); };
      await pc.setRemoteDescription({ type: "offer", sdp: s.sdp });
      for (const c of queued.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.socket.signal(from, { cid: s.cid, kind: "answer", sdp: answer.sdp! } satisfies Signal);
    } else if (s.kind === "ice") {
      const pc = this.peers.get(`${from}:${s.cid}`);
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
      if (m.type === "get") {
        try {
          for (const p of this.shared()) await sendBlob(dc, p.blob, p.slot, p.blob.type);
          dc.send(JSON.stringify({ type: "done" }));
        } catch { dc.close(); }
      } else if (m.type === "photo") {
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
