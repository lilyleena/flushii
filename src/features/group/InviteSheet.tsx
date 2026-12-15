"use client";
import { Check, Copy, Send, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { haptic } from "@/features/telegram/haptics";
import { inviteLinks } from "@/features/telegram/session";
import { canNativeShare, copyText, nativeShareLink, shareToTelegram } from "@/features/telegram/share";

export function InviteSheet({ open, onClose, token, title }: { open: boolean; onClose: () => void; token: string; title: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const links = open ? inviteLinks(token) : null;
  const url = links?.preferred ?? "";
  const text = `Join my Flushii "${title}" and add your photo!`;

  useEffect(() => {
    if (!open || !url) return;
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: "#34243F", light: "#FFFFFF" } }).then((d) => alive && setQr(d)).catch(() => undefined);
    return () => { alive = false; };
  }, [open, url]);

  return (
    <Sheet open={open} onClose={onClose} title="Invite friends" testId="invite-sheet">
      <div className="space-y-4">
        <p className="text-muted">Anyone with this link can join and fill an empty spot. Each link is unique to this booth.</p>
        <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-card p-2 pl-4">
          <input readOnly value={url} aria-label="Invitation link" data-testid="invite-url" className="min-w-0 flex-1 bg-transparent text-sm outline-none" onFocus={(e) => e.currentTarget.select()} />
          <Button
            size="sm"
            variant={copied ? "lavender" : "primary"}
            data-testid="copy-link"
            onClick={async () => {
              const ok = await copyText(url);
              if (ok) { setCopied(true); haptic.notify("success"); toast.success("Link copied!"); setTimeout(() => setCopied(false), 2000); }
              else toast.error("Couldn't copy. Select the link and copy it manually.");
            }}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="blue" onClick={() => shareToTelegram(url, text)} data-testid="share-telegram-invite"><Send className="h-4 w-4" />Telegram</Button>
          {canNativeShare() ? (
            <Button variant="lavender" onClick={() => nativeShareLink(url, title, text)} data-testid="share-native-invite"><Share2 className="h-4 w-4" />More…</Button>
          ) : (
            <Button variant="lavender" disabled title="Your browser has no share menu. Copy the link instead."><Share2 className="h-4 w-4" />More…</Button>
          )}
        </div>
        <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-line bg-card p-4">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR code for the invitation link" width={180} height={180} className="pixelated rounded-md" data-testid="invite-qr" />
          ) : <div className="h-[180px] w-[180px] animate-pulse rounded-md bg-line" />}
          <span className="text-sm text-muted">Friends nearby can scan this</span>
        </div>
      </div>
    </Sheet>
  );
}
