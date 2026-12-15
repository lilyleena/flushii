"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Check, FlipHorizontal2, ImagePlus, RefreshCcw, RotateCcw, Timer, X, Zap, ZapOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PixelIcon } from "@/components/ui/Pixel";
import { useBackHandler } from "@/features/telegram/chrome-hooks";
import { haptic } from "@/features/telegram/haptics";
import { cn } from "@/lib/utils";
import { useMeStore } from "@/services/me-store";
import { cameraSupported, useCamera } from "./useCamera";

interface Props {
  open: boolean;
  onClose: () => void;
  /** called with 1..count photos once the user confirms */
  onDone: (blobs: Blob[]) => void;
  /** slot aspect ratio (w/h) */
  aspect: number;
  /** how many photos to take in one go (photobooth sequence) */
  count?: number;
  title?: string;
}

const TIMERS = [0, 3, 5, 10] as const;
type Phase = "live" | "shooting" | "review";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function CameraBooth({ open, onClose, onDone, aspect, count = 1, title }: Props) {
  const prefs = useMeStore((s) => s.prefs);
  const cam = useCamera();
  const [timer, setTimer] = useState<number>(prefs.defaultTimer);
  const [phase, setPhase] = useState<Phase>("live");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [screenFlash, setScreenFlash] = useState(false);
  const [shot, setShot] = useState(0);
  const [results, setResults] = useState<{ blob: Blob; url: string }[]>([]);
  const alive = useRef(true);
  const cancel = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const { start, stop } = cam;

  useBackHandler(open ? onClose : null);
  useEffect(() => { if (open) setTimer(prefs.defaultTimer); }, [open, prefs.defaultTimer]);

  const clearResults = useCallback(() => {
    setResults((r) => { r.forEach((x) => URL.revokeObjectURL(x.url)); return []; });
  }, []);

  useEffect(() => {
    alive.current = true;
    if (open) {
      setPhase("live"); setShot(0); setCountdown(null); clearResults();
      void start("user");
    } else {
      cancel.current++;
      stop();
    }
    return () => { alive.current = false; cancel.current++; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const mirror = cam.facing === "user" && prefs.mirrorFront;

  async function runSequence() {
    if (cam.status !== "ready") return;
    const run = ++cancel.current;
    const stale = () => !alive.current || run !== cancel.current;
    setPhase("shooting");
    clearResults();
    const out: { blob: Blob; url: string }[] = [];
    for (let i = 0; i < count; i++) {
      setShot(i + 1);
      for (let t = timer; t > 0; t--) {
        setCountdown(t);
        haptic.select();
        await sleep(1000);
        if (stale()) return;
      }
      setCountdown(null);
      const useScreen = !cam.torchSupported && screenFlashOn;
      if (useScreen) { setScreenFlash(true); await sleep(220); }
      setFlash(true);
      haptic.impact("heavy");
      try {
        const blob = await cam.capture(aspect, mirror);
        out.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        if (!stale()) { setPhase("live"); }
        return;
      }
      setTimeout(() => { setFlash(false); setScreenFlash(false); }, 160);
      if (i < count - 1) { await sleep(900); if (stale()) return; }
    }
    setResults(out);
    setPhase("review");
    haptic.notify("success");
  }

  const [screenFlashOn, setScreenFlashOn] = useState(false);

  async function onFlashToggle() {
    haptic.select();
    if (cam.torchSupported) await cam.toggleTorch();
    else setScreenFlashOn((v) => !v);
  }
  const flashActive = cam.torchSupported ? cam.torchOn : screenFlashOn;

  function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, count);
    clearResults();
    setResults(list.map((f) => ({ blob: f, url: URL.createObjectURL(f) })));
    setPhase("review");
  }

  function retake() {
    clearResults();
    setShot(0);
    setPhase("live");
    if (cam.status !== "ready") void start(cam.facing);
  }

  if (!open) return null;
  const unavailable = cam.status === "denied" || cam.status === "unsupported" || cam.status === "error";

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-plum text-cream" role="dialog" aria-modal="true" aria-label="Photobooth camera" data-testid="camera-booth">
      <div className="dots-bg relative flex h-full w-full max-w-[480px] flex-col" style={{ paddingTop: "calc(var(--sat) + var(--csat) + 8px)", paddingBottom: "calc(var(--sab) + 12px)" }}>
        {/* top bar */}
        <div className="flex items-center justify-between gap-2 px-4 pb-2">
          <button onClick={onClose} aria-label="Close camera" className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-cream/60 bg-plum" data-testid="camera-close">
            <X className="h-6 w-6" />
          </button>
          <div className="text-center">
            <div className="font-pixel text-sm tracking-widest text-pink">PHOTOBOOTH</div>
            <div className="text-sm text-cream/80">{title ?? (count > 1 ? `${count} photos in a row` : "Say cheese!")}</div>
          </div>
          <button
            onClick={onFlashToggle}
            aria-label={flashActive ? "Turn flash off" : "Turn flash on"}
            aria-pressed={flashActive}
            disabled={unavailable || phase !== "live"}
            className={cn("flex h-12 w-12 items-center justify-center rounded-full border-2 disabled:opacity-40", flashActive ? "border-yellow-200 bg-yellow-200 text-plum" : "border-cream/60 bg-plum")}
            data-testid="camera-flash"
          >
            {flashActive ? <Zap className="h-5 w-5" /> : <ZapOff className="h-5 w-5" />}
          </button>
        </div>

        {/* viewfinder */}
        <div className="flex min-h-0 flex-1 items-center justify-center px-5">
          <div className="relative w-full overflow-hidden rounded-md border-4 border-cream bg-black shadow-[0_0_0_4px_var(--plum),0_0_0_7px_var(--pink)]" style={{ aspectRatio: String(aspect), maxHeight: "100%", maxWidth: `calc((100dvh - 330px) * ${aspect})` }}>
            {phase === "review" ? (
              count > 1 ? (
                <div className="grid h-full w-full grid-cols-2 gap-1 overflow-y-auto bg-plum p-1" data-testid="camera-review">
                  {results.map((r, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={r.url} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full rounded-sm object-cover" />
                  ))}
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={results[0]?.url} alt="Your photo" className="h-full w-full object-cover" data-testid="camera-review" />
              )
            ) : (
              <>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video ref={cam.attach} playsInline muted autoPlay className={cn("h-full w-full object-cover", mirror && "-scale-x-100", cam.status !== "ready" && "invisible")} data-testid="camera-video" />
                {cam.status === "requesting" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center" role="status">
                    <PixelIcon name="camera" size={56} className="anim-bob" />
                    <p className="font-display text-lg">Waiting for camera permission…</p>
                    <p className="text-sm text-cream/70">Tap “Allow” when your device asks.</p>
                  </div>
                )}
                {unavailable && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-plum p-5 text-center" role="alert" data-testid="camera-problem">
                    <PixelIcon name={cam.status === "denied" ? "face-sleepy" : "cloud"} size={56} />
                    <p className="font-display text-xl">{cam.status === "denied" ? "Camera is blocked" : "No camera available"}</p>
                    <p className="text-sm text-cream/80">{cam.message}</p>
                    {cam.status === "denied" && (
                      <p className="text-xs text-cream/60">Allow camera access in your browser or Telegram settings, then try again. You can also upload a photo instead.</p>
                    )}
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                      {cam.status !== "unsupported" && <Button size="sm" variant="secondary" onClick={() => start(cam.facing)}><RefreshCcw className="h-4 w-4" />Try again</Button>}
                      <Button size="sm" onClick={() => fileRef.current?.click()} data-testid="camera-upload-fallback"><ImagePlus className="h-4 w-4" />Upload photo</Button>
                    </div>
                  </div>
                )}
                {cam.status === "ready" && phase === "live" && (
                  <>
                    <span className="anim-blink absolute left-3 top-3 flex items-center gap-1.5 font-pixel text-xs text-pink"><span className="h-2.5 w-2.5 rounded-full bg-[#ff5a6e]" />LIVE</span>
                    {count > 1 && <span className="absolute right-3 top-3 font-pixel text-xs">0/{count}</span>}
                  </>
                )}
                {phase === "shooting" && count > 1 && <span className="absolute right-3 top-3 font-pixel text-sm text-pink">{shot}/{count}</span>}
                <AnimatePresence>
                  {countdown !== null && (
                    <motion.div key={countdown} initial={{ scale: 1.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.35 }} className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="camera-countdown" aria-live="assertive">
                      <span className="font-display text-[9rem] font-bold leading-none text-white drop-shadow-[0_6px_0_var(--plum)]">{countdown}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
            {/* corner brackets */}
            {["left-2 top-2 border-l-4 border-t-4", "right-2 top-2 border-r-4 border-t-4", "left-2 bottom-2 border-l-4 border-b-4", "right-2 bottom-2 border-r-4 border-b-4"].map((c) => (
              <span key={c} className={cn("pointer-events-none absolute h-5 w-5 border-pink/90", c)} aria-hidden />
            ))}
            <AnimatePresence>{flash && <motion.div initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} className="pointer-events-none absolute inset-0 bg-white" data-testid="camera-flash-effect" />}</AnimatePresence>
          </div>
        </div>

        {/* controls */}
        <div className="px-5 pt-3">
          {phase === "review" ? (
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" size="lg" onClick={retake} data-testid="camera-retake"><RotateCcw className="h-5 w-5" />Retake</Button>
              <Button size="lg" onClick={() => { const blobs = results.map((r) => r.blob); onDone(blobs); }} data-testid="camera-confirm"><Check className="h-5 w-5" />Use {count > 1 && results.length > 1 ? "photos" : "photo"}</Button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <div className="flex w-24 flex-col items-center gap-1">
                <button onClick={() => fileRef.current?.click()} aria-label="Upload from device" className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-cream/60 bg-plum" data-testid="camera-upload">
                  <ImagePlus className="h-6 w-6" />
                </button>
                <span className="font-pixel text-[11px] text-cream/70">upload</span>
              </div>

              <button
                onClick={runSequence}
                disabled={cam.status !== "ready" || phase !== "live"}
                aria-label={count > 1 ? `Start ${count}-photo sequence` : "Take photo"}
                className="group relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-cream bg-plum transition-transform active:scale-95 disabled:opacity-40"
                data-testid="camera-shutter"
              >
                <span className="absolute inset-1 rounded-full border-2 border-dashed border-pink/70" aria-hidden />
                <span className="h-[68px] w-[68px] rounded-full border-4 border-plum bg-pink transition-transform group-active:scale-90" />
              </button>

              <div className="flex w-24 flex-col items-center gap-1">
                <div className="flex gap-1.5">
                  <button
                    onClick={() => { haptic.select(); setTimer(TIMERS[(TIMERS.indexOf(timer as 0 | 3 | 5 | 10) + 1) % TIMERS.length]); }}
                    aria-label={`Timer: ${timer === 0 ? "off" : `${timer} seconds`}. Tap to change`}
                    className="flex h-12 min-w-12 items-center justify-center gap-1 rounded-2xl border-2 border-cream/60 bg-plum px-2 font-pixel text-sm"
                    data-testid="camera-timer"
                  >
                    <Timer className="h-4 w-4" />{timer === 0 ? "off" : `${timer}s`}
                  </button>
                  {cam.canSwitch && (
                    <button onClick={() => cam.switchCamera()} aria-label="Switch camera" className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-cream/60 bg-plum" data-testid="camera-switch">
                      <FlipHorizontal2 className="h-5 w-5" />
                    </button>
                  )}
                </div>
                <span className="font-pixel text-[11px] text-cream/70">{cam.facing === "user" ? "selfie" : "rear"}</span>
              </div>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple={count > 1} className="sr-only" data-testid="camera-file-input" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <AnimatePresence>{screenFlash && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-[60] bg-white" />}</AnimatePresence>
      </div>
    </div>
  );
}

export { cameraSupported };
