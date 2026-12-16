"use client";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { CheckCircle2, Clock, Download, Lock, Radio, ShieldCheck, Trash2, UserPlus, Users, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Controls";
import { EmptyState, Loader, PixelIcon } from "@/components/ui/Pixel";
import { ConfirmDialog } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { CameraBooth } from "@/features/camera/CameraBooth";
import { StripCanvas } from "@/features/editor/components/StripCanvas";
import { FitBox } from "@/features/editor/components/FitBox";
import { importImage, type Asset } from "@/features/editor/assets";
import { createComposition } from "@/features/editor/model/defaults";
import { computeLayout } from "@/features/editor/model/layout";
import { buildTemplateStyle, getTemplate } from "@/features/editor/model/templates";
import type { Composition } from "@/features/editor/model/types";
import type { SlotUiState } from "@/features/editor/render/render";
import { useBoothStore } from "@/features/editor/store/booth-store";
import { useBackHandler } from "@/features/telegram/chrome-hooks";
import { haptic } from "@/features/telegram/haptics";
import type { SessionDTO, SlotDTO } from "@/lib/types";
import { sessionsApi } from "@/services/api";
import { ApiClientError, errorMessage } from "@/services/http";
import { useMemoryPhotos } from "./memory-photos";
import { HostReceiver, sendPhotoToHost, TransferError } from "./realtime/webrtc";
import { sniffImageBlob } from "./realtime/sniff";
import { InviteSheet } from "./InviteSheet";
import { PhotoPrep } from "./PhotoPrep";
import { useLiveSession } from "./useLiveSession";
import { useOwnerPhotos } from "./useOwnerPhotos";

const statusCopy = (s: SessionDTO) =>
  s.status === "expired" ? "This booth has expired." : s.endReason === "owner-left" ? "The host left, so this booth is closed." : "The host closed this booth.";

export function SessionRoom({ token }: { token: string }) {
  const router = useRouter();
  const [celebrate, setCelebrate] = useState(false);
  const [toastLine, setToastLine] = useState<string | null>(null);

  const onChange = useCallback((prev: SessionDTO, next: SessionDTO) => {
    if (prev.progress.done < next.progress.done && next.viewer.role === "creator") {
      const newlyDone = next.slots.find((s, i) => s.state === "completed" && prev.slots[i]?.state !== "completed" && !s.mine);
      if (newlyDone?.person) setToastLine(`${newlyDone.person.name} added a photo`);
      haptic.notify("success");
    }
    if (next.people.length > prev.people.length && next.viewer.role === "creator") {
      setToastLine(`${next.people.at(-1)?.name ?? "A friend"} joined`);
    }
    if (!prev.completedAt && next.completedAt) {
      setCelebrate(true);
      haptic.notify("success");
    }
  }, []);

  const { session, error, status, refresh, apply, socket, addSignalListener } = useLiveSession(token, onChange);
  const held = useMemoryPhotos((m) => m.byToken[token]);
  const ownerPhotos = useOwnerPhotos(session, status, socket, addSignalListener);
  const [lostNote, setLostNote] = useState<number | null>(null);
  const sessionRef = useRef<SessionDTO | null>(null);
  sessionRef.current = session;
  const isHost = session?.viewer.role === "creator";
  const hostLive = isHost && !!session && (session.status === "open" || session.status === "complete");
  const [busy, setBusy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pickSlot, setPickSlot] = useState<number | null>(null);
  const [camera, setCamera] = useState<number | null>(null);
  const [prep, setPrep] = useState<{ index: number; blob: Blob } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"close" | { pid: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadIndex = useRef<number | null>(null);
  const loadSession = useBoothStore((s) => s.loadFromSession);

  useBackHandler(null);

  useEffect(() => {
    if (!toastLine) return;
    toast.info(toastLine);
    setToastLine(null);
  }, [toastLine]);

  // confetti once when it completes while viewing (reduced-motion aware)
  useEffect(() => {
    if (!celebrate) return;
    confetti({ particleCount: 140, spread: 90, origin: { y: 0.4 }, colors: ["#FFB8D2", "#CDBBFF", "#BDE5FF", "#FFD86B", "#FFFFFF"], disableForReducedMotion: true });
    const t = setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, disableForReducedMotion: true }), 300);
    return () => clearTimeout(t);
  }, [celebrate]);

  // photos live only in this tab's memory: the host holds everyone's, a guest holds their own
  const assets = useMemo<Record<string, Asset>>(() => Object.fromEntries([...Object.values(held ?? {}).map((h) => h.asset), ...Object.values(ownerPhotos)].map((a) => [a.id, a])), [held, ownerPhotos]);

  // HOST: announce this tab as the photo receiver, then reconcile what is really still in memory
  useEffect(() => {
    if (!socket || !isHost) return;
    socket.becomeHost();
  }, [socket, isHost]);

  const reconciled = useRef(false);
  useEffect(() => {
    if (!isHost || reconciled.current || !session) return;
    reconciled.current = true;
    const mine = Object.keys(useMemoryPhotos.getState().byToken[token] ?? {}).map(Number);
    sessionsApi.held(token, mine).then((r) => { apply(r.session); if (r.lost > 0) setLostNote(r.lost); }).catch(() => { reconciled.current = false; });
  }, [isHost, session, token, apply]);

  useEffect(() => {
    if (!socket || !hostLive) return;
    const rx = new HostReceiver(socket, async ({ pid, slot, blob }) => {
      const cur = sessionRef.current;
      if (!cur || (cur.status !== "open" && cur.status !== "complete")) return { ok: false, reason: "This booth has ended." };
      if (!(await sniffImageBlob(blob))) return { ok: false, reason: "That file isn't a photo." };
      let decoded;
      try { decoded = await importImage(blob, { maxEdge: 1800 }); }
      catch { return { ok: false, reason: "The host couldn't open that photo." }; }
      const store = useMemoryPhotos.getState();
      const previous = store.byToken[token]?.[slot];
      store.hold(token, slot, { blob: decoded.blob, asset: decoded.asset });
      try {
        apply(await sessionsApi.complete(token, slot, pid)); // metadata only
        return { ok: true };
      } catch (e) {
        if (previous) store.hold(token, slot, previous); else store.drop(token, slot);
        return { ok: false, reason: errorMessage(e, "The host couldn't accept the photo.") };
      }
    }, () => {
      const photos = useMemoryPhotos.getState().byToken[token] ?? {};
      // only the host's own slots: friends' photos stay between them and the host
      return (sessionRef.current?.slots ?? []).flatMap((x) => (x.state === "completed" && x.mine && photos[x.index] ? [{ slot: x.index, blob: photos[x.index].blob }] : []));
    });
    const off = addSignalListener((from, data) => void rx.handleSignal(from, data));
    return () => { off(); rx.close(); };
  }, [socket, hostLive, token, apply, addSignalListener]);

  // HOST: warn before the tab goes away while photos only exist in memory
  const holdingCount = Object.keys(held ?? {}).length;
  useEffect(() => {
    if (!hostLive || holdingCount === 0) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [hostLive, holdingCount]);

  const composition: Composition | null = useMemo(() => {
    if (!session) return null;
    const t = getTemplate(session.themeId);
    const c = createComposition(`session:${session.token}`, session.layout, t ? buildTemplateStyle(t) : undefined, t ? (t.overlays as never[]) : []);
    c.style = { ...c.style, caption: session.title.slice(0, 40) };
    session.slots.forEach((_, i) => { const a = held?.[i]?.asset ?? ownerPhotos[i]; if (a) c.slots[i].assetId = a.id; });
    return c;
  }, [session, held, ownerPhotos]);

  const slotStates: SlotUiState[] = useMemo(
    () => session?.slots.map((s) => ({ state: s.state, label: s.state === "empty" ? "open" : s.state === "reserved" ? (s.mine ? "you…" : `${s.person?.name ?? "someone"}…`) : held?.[s.index] ? null : s.mine ? "you" : `${s.person?.name ?? "friend"} ✓` })) ?? [],
    [session, held],
  );

  if (error && !session) return <RoomError error={error} onHome={() => router.push("/")} />;
  if (!session || !composition) return <Loader label="Opening the booth" />;

  const s = session;
  const layout = computeLayout(composition.layout, composition.style.spacing);
  const role = s.viewer.role;
  const isCreator = role === "creator";
  const joined = role !== "visitor";
  const live = s.status === "open" || s.status === "complete";
  const mine = s.slots.find((x) => x.mine);
  const full = s.status === "complete";
  const empties = s.slots.filter((x) => x.state === "empty").length;

  async function run<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | null> {
    setBusy(true);
    try {
      const r = await fn();
      if (okMsg) toast.success(okMsg);
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      if (e instanceof ApiClientError && ["SLOT_TAKEN", "SLOT_LIMIT"].includes(e.code)) void refresh();
      return null;
    } finally {
      setBusy(false);
    }
  }

  const join = () => run(async () => { apply(await sessionsApi.join(token)); haptic.notify("success"); }, "You're in! Pick a spot.");

  async function claim(slot: SlotDTO) {
    if (!joined) { const ok = await run(async () => { apply(await sessionsApi.join(token)); return true; }); if (!ok) return; }
    const r = await run(async () => { apply(await sessionsApi.reserve(token, slot.index)); return true; });
    if (r) setPickSlot(slot.index);
  }

  async function cancelPick() {
    const i = pickSlot;
    setPickSlot(null);
    if (i !== null && s.slots[i]?.state === "reserved" && s.slots[i].mine) {
      try { apply(await sessionsApi.release(token, i)); } catch { /* lapses on its own */ }
    }
  }

  async function onBlob(index: number, blob: Blob) {
    setCamera(null);
    try {
      // normalise (EXIF, size) before framing
      const { asset, blob: norm } = await importImage(blob, { maxEdge: 1800 });
      void asset;
      setPrep({ index, blob: norm });
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't open that photo."));
    }
  }

  async function submit(index: number, blob: Blob) {
    if (!socket) return;
    if (!s.hostOnline) { setSendError("The host isn't connected right now. Photos go straight to their device, so ask them to open the booth, then retry."); return; }
    setSendError(null);
    setBusy(true);
    try {
      await sendPhotoToHost(socket, addSignalListener, blob, index); // peer-to-peer; the server never sees it
      const { asset, blob: mem } = await importImage(blob, { maxEdge: 1800 });
      useMemoryPhotos.getState().hold(token, index, { blob: mem, asset });
      setPrep(null); setPickSlot(null);
      haptic.notify("success");
      toast.success(`Photo sent to ${s.creator.name}!`);
      void refresh();
    } catch (e) {
      const msg = e instanceof TransferError ? e.message : errorMessage(e, "Couldn't send your photo.");
      setSendError(msg);
      toast.error(msg);
      haptic.notify("error");
    } finally {
      setBusy(false);
    }
  }

  async function openEditor() {
    const list = Object.values(assets);
    if (list.length === 0) { toast.error("The photos aren't in this tab anymore."); return; }
    loadSession(composition!, list, { token: s.token, title: s.title });
    router.push("/create");
  }

  const tapSlot = (slot: SlotDTO) => {
    if (!live) return;
    if (slot.state === "empty") void claim(slot);
    else if (slot.mine && (slot.state === "reserved" || s.allowEdits || isCreator)) setPickSlot(slot.index);
    else if (slot.state === "completed" && !slot.mine) toast.info(`${slot.person?.name ?? "A friend"}'s photo`);
    else if (slot.state === "reserved" && !slot.mine) toast.info(`${slot.person?.name ?? "Someone"} is picking this one`);
    else if (slot.mine) toast.info("The creator turned off photo changes.");
  };

  const pct = Math.round((s.progress.done / s.progress.total) * 100);

  return (
    <div className="space-y-4 pb-6 pt-1" data-testid="session-room" data-status={s.status} data-role={role}>
      <div>
        <div className="flex items-center gap-2 font-pixel text-[12px] uppercase tracking-wider text-muted">
          <span>{isCreator ? "Your booth" : "You're invited"}</span>
          <LiveBadge status={status} />
        </div>
        <h2 className="font-display text-3xl font-bold leading-tight" data-testid="session-title">{s.title}</h2>
        {s.description && <p className="mt-1 text-muted" data-testid="session-description">{s.description}</p>}
        <div className="mt-2 flex items-center gap-2 text-sm">
          <Avatar name={s.creator.name} src={s.creator.photoUrl} size={28} />
          <span>by <b>{s.creator.name}</b></span>
          {s.expiresAt && live && <span className="ml-auto flex items-center gap-1 text-muted"><Clock className="h-4 w-4" />ends {new Date(s.expiresAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>}
        </div>
      </div>

      {!live && (
        <div role="status" data-testid="session-ended" className="chunky-sm flex items-center gap-2 rounded-2xl bg-soft-pink p-3 font-semibold text-plum">
          <Lock className="h-5 w-5" />{statusCopy(s)}
        </div>
      )}

      {/* progress */}
      <div className="chunky-sm rounded-2xl bg-card p-3" aria-live="polite">
        <div className="mb-1.5 flex items-center justify-between font-display font-semibold">
          <span data-testid="progress-text">{s.progress.done} out of {s.progress.total} memories completed</span>
          <span className="font-pixel text-sm text-muted">{pct}%</span>
        </div>
        <div className="h-4 overflow-hidden rounded-full border-2 border-ink bg-soft-pink" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Photo strip progress">
          <motion.div className="h-full bg-pink" initial={false} animate={{ width: `${pct}%` }} transition={{ type: "spring", damping: 22 }} />
        </div>
      </div>

      {isHost && live && (
        <div className="chunky-sm flex gap-2 rounded-2xl bg-baby-blue/60 p-3 text-sm text-plum" data-testid="host-memory-note" role="note">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span><b>Keep this tab open.</b> Friends&apos; photos travel straight to this device and are never stored on a server. Friends who join can see your own photo. If you close or refresh Flushii, unsaved photos may be lost.</span>
        </div>
      )}
      {isHost && lostNote !== null && (
        <div className="chunky-sm rounded-2xl bg-soft-pink p-3 text-sm font-semibold text-plum" role="alert" data-testid="photos-lost">
          {lostNote} photo{lostNote === 1 ? " was" : "s were"} lost because this tab was reloaded. Those spots are open again, so invite friends to resend.
        </div>
      )}
      {!isHost && joined && live && (
        <div className="chunky-sm flex gap-2 rounded-2xl bg-baby-blue/60 p-3 text-sm text-plum" data-testid="guest-privacy-note" role="note">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Your photo goes straight to {s.creator.name}&apos;s device, not to our servers.</span>
        </div>
      )}
      {!isHost && live && !s.hostOnline && (
        <div className="chunky-sm flex gap-2 rounded-2xl bg-soft-pink p-3 text-sm font-semibold text-plum" role="status" data-testid="host-offline">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{s.creator.name} isn&apos;t connected right now. Photos can only be sent while the host has this booth open.</span>
        </div>
      )}

      {/* strip */}
      <div className="relative chunky rounded-3xl bg-tint p-3">
        <div className="h-[46dvh] min-h-[280px]">
          <FitBox aspect={layout.width / layout.height}>
            <StripCanvas composition={composition} assets={assets} placeholders slotStates={slotStates} testId="session-strip">
              {s.slots.map((slot, i) => {
                const r = layout.slotRects[i];
                const aria = slot.state === "empty" ? `Slot ${i + 1}: empty, tap to take this spot` : slot.state === "reserved" ? `Slot ${i + 1}: reserved by ${slot.mine ? "you" : slot.person?.name}` : `Slot ${i + 1}: completed by ${slot.mine ? "you" : slot.person?.name}`;
                return (
                  <button
                    key={i}
                    aria-label={aria}
                    data-testid={`room-slot-${i}`}
                    data-state={slot.state}
                    data-photo={composition.slots[i].assetId ? "shown" : undefined}
                    disabled={busy}
                    onClick={() => tapSlot(slot)}
                    className="absolute rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-lavender"
                    style={{ left: `${(r.x / layout.width) * 100}%`, top: `${(r.y / layout.height) * 100}%`, width: `${(r.w / layout.width) * 100}%`, height: `${(r.h / layout.height) * 100}%`, boxShadow: slot.mine ? "0 0 0 3px #fff, 0 0 0 6px #ff7aa8" : undefined }}
                  />
                );
              })}
            </StripCanvas>
          </FitBox>
        </div>
        <AnimatePresence>
          {celebrate && (
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-6 top-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-pink px-4 py-3 text-center font-display text-lg font-bold" data-testid="celebration" role="status">
              <PixelIcon name="star-yellow" size={24} />Strip complete!<PixelIcon name="heart-lavender" size={24} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* actions */}
      <div className="space-y-3">
        {!joined && live && !full && (
          <Button size="lg" block onClick={join} loading={busy} data-testid="join-button"><UserPlus className="h-5 w-5" />Join this booth</Button>
        )}
        {!joined && live && !full && <p className="text-center text-sm text-muted">{empties} spot{empties === 1 ? "" : "s"} open. Tap one on the strip, or join first.</p>}
        {joined && live && !mine && !isCreator && !full && <p className="text-center font-semibold" data-testid="pick-hint">Tap an open spot on the strip to add your photo.</p>}
        {isCreator && live && (
          <Button size="lg" block variant={full ? "secondary" : "primary"} onClick={() => setInviteOpen(true)} data-testid="invite-friends"><Users className="h-5 w-5" />Invite friends</Button>
        )}
        {isCreator && full && (
          <Button size="lg" block onClick={openEditor} data-testid="finish-strip"><Download className="h-5 w-5" />Customize & export strip</Button>
        )}
        {!isCreator && full && <p className="text-center font-semibold" data-testid="complete-note">Every slot is filled! {s.creator.name} will share the final strip.</p>}
      </div>

      {/* people */}
      <section aria-label="Participants">
        <h3 className="mb-2 font-pixel text-[13px] uppercase tracking-wider text-muted">In the booth ({s.people.length})</h3>
        <ul className="space-y-2" data-testid="participants">
          {s.people.map((p) => {
            const slot = s.slots.find((x) => x.person?.pid === p.pid);
            return (
              <li key={p.pid} className="chunky-sm flex items-center gap-3 rounded-2xl bg-card px-3 py-2" data-testid="participant">
                <Avatar name={p.name} src={p.photoUrl} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{p.name}{p.isMe && " (you)"}{p.role === "creator" && <span className="ml-2 rounded-full bg-lavender px-2 py-0.5 font-pixel text-[11px]">host</span>}</div>
                  <div className="text-sm text-muted">{slot ? (slot.state === "completed" ? `Added photo ${slot.index + 1}` : `Choosing photo ${slot.index + 1}…`) : "No spot yet"}</div>
                </div>
                {slot?.state === "completed" && <CheckCircle2 className="h-5 w-5 text-[#2fae6a]" aria-label="Done" />}
                {isCreator && p.role !== "creator" && live && (
                  <Button size="icon" variant="ghost" className="h-10 w-10" aria-label={`Remove ${p.name}`} data-testid="remove-participant" onClick={() => setConfirm({ pid: p.pid, name: p.name })}><Trash2 className="h-4 w-4" /></Button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isCreator && live && (
        <Button variant="ghost" block onClick={() => setConfirm("close")} data-testid="close-session"><Lock className="h-4 w-4" />End session</Button>
      )}

      {/* source picker for the claimed slot */}
      <AnimatePresence>
        {pickSlot !== null && camera === null && !prep && (
          <SlotSource
            index={pickSlot}
            hasPhoto={s.slots[pickSlot]?.state === "completed"}
            reservedForSec={s.slots[pickSlot]?.reservedForSec ?? null}
            onCamera={() => setCamera(pickSlot)}
            onUpload={() => { uploadIndex.current = pickSlot; fileRef.current?.click(); }}
            onClose={cancelPick}
          />
        )}
      </AnimatePresence>

      <CameraBooth open={camera !== null} onClose={() => setCamera(null)} aspect={composition.layout.aspect} onDone={(b) => camera !== null && void onBlob(camera, b[0])} title={`Photo ${(camera ?? 0) + 1}`} />
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" data-testid="session-file-input" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && uploadIndex.current !== null) void onBlob(uploadIndex.current, f); }} />
      {prep && <PhotoPrep blob={prep.blob} aspect={composition.layout.aspect} busy={busy} error={sendError} onCancel={() => { setPrep(null); setSendError(null); }} onConfirm={(b) => submit(prep.index, b)} />}

      <InviteSheet open={inviteOpen} onClose={() => setInviteOpen(false)} token={s.token} title={s.title} />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "close" ? "End this session?" : `Remove ${typeof confirm === "object" && confirm ? confirm.name : ""}?`}
        message={confirm === "close" ? "This ends the session: friends can't send photos anymore and the photos held in this tab aren't stored anywhere else. Export your strip first if you want to keep it." : "Their photo will be removed from the strip and they won't be able to rejoin."}
        confirmLabel={confirm === "close" ? "End session" : "Remove"}
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const c = confirm;
          if (!c) return;
          await run(async () => { apply(c === "close" ? await sessionsApi.close(token) : await sessionsApi.removePerson(token, c.pid)); });
          setConfirm(null);
        }}
      />
    </div>
  );
}

function LiveBadge({ status }: { status: "connecting" | "live" | "polling" }) {
  return (
    <span className="ml-auto flex items-center gap-1 normal-case" data-testid="live-status" data-live={status}>
      {status === "live" ? <Radio className="h-3.5 w-3.5 text-[#2fae6a]" /> : <WifiOff className="h-3.5 w-3.5" />}
      {status === "live" ? "live" : status === "polling" ? "syncing" : "connecting"}
    </span>
  );
}

function SlotSource({ index, hasPhoto, reservedForSec, onCamera, onUpload, onClose }: { index: number; hasPhoto: boolean; reservedForSec: number | null; onCamera: () => void; onUpload: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" data-testid="slot-source">
      <div className="absolute inset-0 bg-plum/50" onClick={onClose} aria-hidden />
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 320 }} role="dialog" aria-modal="true" aria-label={`Photo ${index + 1}`} className="chunky relative z-10 w-full max-w-[480px] space-y-3 rounded-t-3xl border-b-0 bg-paper p-5 pb-[calc(var(--sab)+1.25rem)]">
        <h2 className="font-display text-xl font-semibold">{hasPhoto ? `Change photo ${index + 1}` : `Spot ${index + 1} is yours!`}</h2>
        {!hasPhoto && reservedForSec !== null && <p className="text-sm text-muted">We&apos;re holding it for a few minutes while you pick a photo.</p>}
        <Button block size="lg" onClick={onCamera} data-testid="room-camera">Take a photo</Button>
        <Button block size="lg" variant="lavender" onClick={onUpload} data-testid="room-upload">Upload from device</Button>
        <Button block variant="ghost" onClick={onClose} data-testid="room-cancel">{hasPhoto ? "Cancel" : "Give up this spot"}</Button>
      </motion.div>
    </div>
  );
}

function RoomError({ error, onHome }: { error: ApiClientError; onHome: () => void }) {
  const gone = error.code === "NOT_FOUND";
  return (
    <div className="pt-6" data-testid="room-error">
      <EmptyState
        icon="cloud"
        title={gone ? "This invitation isn't valid" : "Couldn't open the booth"}
        body={gone ? "The link may be mistyped, or the booth was removed. Ask your friend to send it again." : error.message}
        action={<Button onClick={onHome}>Back to Flushii</Button>}
      />
    </div>
  );
}
