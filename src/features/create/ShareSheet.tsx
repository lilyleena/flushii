"use client";
import { Download, Share2, Info } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { PixelIcon } from "@/components/ui/Pixel";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import type { ExportFormat } from "@/features/editor/model/types";
import { downloadBlob, shareFile } from "@/features/export/delivery";
import type { ExportResult } from "@/features/export/exporter";
import { errorMessage } from "@/services/http";

interface Platform {
  id: string;
  label: string;
  sprite: string;
  format: ExportFormat;
  sizeHint: string;
  steps: string[];
}

const PLATFORMS: Platform[] = [
  { id: "instagram", label: "Instagram", sprite: "heart-pink", format: "story", sizeHint: "Story 9:16", steps: ["Open Instagram and tap + (or swipe to Story).", "Pick the image you just saved from your gallery.", "Add stickers or music and share!"] },
  { id: "tiktok", label: "TikTok", sprite: "star-blue", format: "story", sizeHint: "9:16", steps: ["Open TikTok and tap +.", "Tap Upload and choose the saved image.", "Add a sound, then post."] },
  { id: "facebook", label: "Facebook", sprite: "bow-blue", format: "portrait", sizeHint: "Post 4:5", steps: ["Open Facebook and start a new post (or Story).", "Choose the saved image from your gallery.", "Write a caption and share."] },
];

interface Props {
  open: boolean;
  onClose: () => void;
  /** renders the export in the requested format (cached by the caller) */
  render: (format: ExportFormat) => Promise<ExportResult>;
  filename: (r: ExportResult) => string;
}

export function ShareSheet({ open, onClose, render, filename }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [steps, setSteps] = useState<Platform | null>(null);
  const text = "Made with Flushii. Little moments, big memories.";

  async function viaFile(id: string, format: ExportFormat, platform: Platform | null) {
    setBusy(id);
    try {
      const r = await render(format);
      const res = await shareFile(r.blob, filename(r), text);
      if (res === "shared") { toast.success("Shared!"); onClose(); }
      else if (res === "unsupported") {
        if (downloadBlob(r.blob, filename(r)) === "preview") { onClose(); return; }
        toast.success("Image saved to your device");
        setSteps(platform);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const telegramSteps: Platform = { id: "telegram", label: "Telegram", sprite: "", format: "strip", sizeHint: "", steps: ["Open the chat you want in Telegram.", "Tap the paperclip and choose Gallery.", "Pick the image you just saved."] };
  const telegramShare = () => viaFile("telegram", "strip", telegramSteps);

  return (
    <Sheet open={open} onClose={() => { setSteps(null); onClose(); }} title="Share your strip" testId="share-sheet">
      <div className="space-y-3">
        <p className="flex gap-2 rounded-2xl bg-baby-blue/60 p-3 text-sm text-plum">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Instagram, TikTok and Facebook can&apos;t be posted to directly from a Telegram Mini App. We&apos;ll prepare the right size and open your share menu, or save the image so you can upload it in a few taps.</span>
        </p>

        <div className="grid gap-2.5">
          <PlatformButton label="Telegram" sprite="face-happy" hint="Send to a chat" busy={busy === "telegram"} onClick={telegramShare} testId="share-telegram" />
          {PLATFORMS.map((p) => (
            <PlatformButton key={p.id} label={p.label} sprite={p.sprite} hint={`Exports ${p.sizeHint}`} busy={busy === p.id} onClick={() => viaFile(p.id, p.format, p)} testId={`share-${p.id}`} />
          ))}
          <PlatformButton label="More apps" sprite="cloud" hint="Use your device share menu" busy={busy === "other"} onClick={() => viaFile("other", "strip", null)} testId="share-other" />
        </div>

        {steps && (
          <div className="chunky-sm rounded-2xl bg-soft-pink p-4 text-plum" data-testid="share-steps" role="status">
            <div className="mb-1 flex items-center gap-2 font-display text-lg font-semibold"><Download className="h-5 w-5" />Saved! Now post it on {steps.label}</div>
            <ol className="list-decimal space-y-1 pl-5 text-[15px]">{steps.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function PlatformButton({ label, sprite, hint, onClick, busy, testId }: { label: string; sprite: string; hint: string; onClick: () => void; busy: boolean; testId: string }) {
  return (
    <Button variant="secondary" block size="lg" onClick={onClick} loading={busy} className="justify-start" data-testid={testId}>
      <PixelIcon name={sprite} size={28} />
      <span className="flex flex-col items-start gap-1">
        <span>{label}</span>
        <span className="font-sans text-xs font-semibold text-muted">{hint}</span>
      </span>
      <Share2 className="ml-auto h-4 w-4 opacity-60" />
    </Button>
  );
}
