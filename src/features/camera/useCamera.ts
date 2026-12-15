"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { canvasToBlob } from "@/features/editor/assets";

export type CameraStatus = "idle" | "requesting" | "ready" | "denied" | "unsupported" | "error";
export type Facing = "user" | "environment";

type TorchTrack = { getCapabilities?: () => MediaTrackCapabilities & { torch?: boolean } };

export function cameraSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Wraps getUserMedia with explicit permission states. Only requests access when `start()` is called. */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [message, setMessage] = useState("");
  const [facing, setFacing] = useState<Facing>("user");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [multiple, setMultiple] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setTorchOn(false);
  }, []);

  const start = useCallback(
    async (want: Facing = "user") => {
      stop();
      if (!cameraSupported()) {
        setStatus("unsupported");
        setMessage(
          window.isSecureContext === false
            ? "Camera access needs a secure (https) connection."
            : "This browser can't open the camera.",
        );
        return;
      }
      setStatus("requesting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        streamRef.current = stream;
        setFacing(want);
        const track = stream.getVideoTracks()[0] as unknown as TorchTrack | undefined;
        setTorchSupported(!!track?.getCapabilities?.().torch);
        navigator.mediaDevices.enumerateDevices().then((d) => setMultiple(d.filter((x) => x.kind === "videoinput").length > 1)).catch(() => undefined);
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
        }
        setStatus("ready");
        setMessage("");
      } catch (e) {
        const name = (e as DOMException).name;
        if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
          setStatus("denied");
          setMessage("Camera access is turned off for Flushii.");
        } else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") {
          setStatus("unsupported");
          setMessage("We couldn't find a camera on this device.");
        } else {
          setStatus("error");
          setMessage("The camera couldn't start. Another app might be using it.");
        }
      }
    },
    [stop],
  );

  // bind the stream when the <video> mounts after the stream
  const attach = useCallback((el: HTMLVideoElement | null) => {
    (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      void el.play().catch(() => undefined);
    }
  }, []);

  const switchCamera = useCallback(() => start(facing === "user" ? "environment" : "user"), [facing, start]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn(!torchOn);
      return true;
    } catch {
      return false;
    }
  }, [torchOn, torchSupported]);

  /** Captures the visible (object-cover) region matching `aspect`, mirrored for selfie view when asked. */
  const capture = useCallback(
    async (aspect: number, mirror: boolean): Promise<Blob> => {
      const v = videoRef.current;
      if (!v || !v.videoWidth) throw new Error("Camera isn't ready yet.");
      const vw = v.videoWidth, vh = v.videoHeight;
      let sw = vw, sh = vw / aspect;
      if (sh > vh) { sh = vh; sw = vh * aspect; }
      const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
      const outW = Math.min(1600, Math.round(sw));
      const outH = Math.round(outW / aspect);
      const c = document.createElement("canvas");
      c.width = outW; c.height = outH;
      const ctx = c.getContext("2d")!;
      if (mirror) { ctx.translate(outW, 0); ctx.scale(-1, 1); }
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, outW, outH);
      return canvasToBlob(c, "image/jpeg", 0.92);
    },
    [],
  );

  useEffect(() => stop, [stop]);

  return { attach, status, message, facing, start, stop, switchCamera, torchSupported, torchOn, toggleTorch, capture, canSwitch: multiple };
}
