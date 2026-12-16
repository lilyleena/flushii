"use client";
import { Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { useBackHandler } from "@/features/telegram/chrome-hooks";
import { canShareFiles, shareFile } from "./delivery";
import { useSaveStore } from "./save-store";

/**
 * Telegram's mobile webviews ignore <a download> (they open the blob as a dead-end page), so there we show
 * the finished image in-app: share sheet where the webview supports it, long-press otherwise.
 */
export function SaveImageOverlay() {
  const item = useSaveStore((s) => s.item);
  const close = useSaveStore((s) => s.close);
  const [src, setSrc] = useState<string | null>(null);
  useBackHandler(item ? close : null);

  useEffect(() => {
    setSrc(null);
    if (!item) return;
    // a data: URL (still memory only) works with long-press "save image" in more webviews than blob:
    const r = new FileReader();
    r.onload = () => setSrc(String(r.result));
    r.readAsDataURL(item.blob);
    return () => { r.onload = null; r.abort(); };
  }, [item]);

  if (!item) return null;
  const shareable = canShareFiles(new File([item.blob], item.filename, { type: item.blob.type }));

  async function share() {
    if (!item) return;
    const res = await shareFile(item.blob, item.filename, "Made with Flushii");
    if (res === "unsupported") toast.info("Press and hold the photo to save it.");
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-paper" role="dialog" aria-modal="true" aria-label="Save your photo" data-testid="save-overlay">
      <div className="flex items-center justify-between px-4 pb-2" style={{ paddingTop: "calc(var(--sat) + var(--csat) + 10px)" }}>
        <h2 className="font-display text-xl font-semibold">Save your photo</h2>
        <button type="button" onClick={close} aria-label="Close" data-testid="save-overlay-close" className="chunky-sm flex h-11 w-11 items-center justify-center rounded-2xl bg-card">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center bg-tint p-4">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Your photo strip" data-testid="save-overlay-image" className="max-h-full max-w-full rounded-md object-contain" style={{ WebkitTouchCallout: "default", userSelect: "auto" }} />
        )}
      </div>
      <div className="space-y-3 px-4 pt-3" style={{ paddingBottom: "calc(var(--sab) + 16px)" }}>
        <p className="text-center text-sm text-muted">
          {shareable ? "Tap the button and choose “Save Image”, or press and hold the photo." : "Press and hold the photo, then choose Save or Download. If nothing appears, take a screenshot."}
        </p>
        {shareable && <Button size="lg" block onClick={share} data-testid="save-overlay-share"><Share2 className="h-5 w-5" />Save to phone</Button>}
        <Button block variant="secondary" onClick={close}>Done</Button>
      </div>
    </div>
  );
}
