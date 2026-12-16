"use client";
import { Download, ExternalLink, Info, Share2, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, buttonStyles } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Controls";
import { EmptyState } from "@/components/ui/Pixel";
import { ConfirmDialog, Sheet } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { downloadBlob, shareFile } from "@/features/export/delivery";
import { haptic } from "@/features/telegram/haptics";
import { timeAgo } from "@/lib/utils";
import { useMemoryGallery, type MemoryCreation } from "./memory-gallery";

type Kind = "all" | "solo" | "group";
const FILTERS: { id: Kind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "solo", label: "Solo" },
  { id: "group", label: "Group" },
];

/** Temporary gallery: only what was made in this tab since it was opened. Nothing is stored. */
export function GalleryPage() {
  const items = useMemoryGallery((s) => s.items);
  const remove = useMemoryGallery((s) => s.remove);
  const [filter, setFilter] = useState<Kind>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const shown = useMemo(() => items.filter((c) => filter === "all" || c.kind === filter), [items, filter]);
  const open = items.find((c) => c.id === openId) ?? null;
  const fileName = (c: MemoryCreation) => `flushii-${c.id}.${c.type === "jpeg" ? "jpg" : "png"}`;

  function download(c: MemoryCreation) {
    haptic.impact("medium");
    const how = downloadBlob(c.blob, fileName(c));
    if (how === "preview") setOpenId(null);
    else toast.success("Downloading your strip");
  }

  async function share(c: MemoryCreation) {
    try {
      const res = await shareFile(c.blob, fileName(c), "Made with Flushii");
      if (res === "unsupported") {
        if (downloadBlob(c.blob, fileName(c)) === "preview") setOpenId(null);
        else toast.info("Saved. Upload it to your favourite app from your device.");
      }
    } catch { toast.error("Couldn't open the share menu. Try Download instead."); }
  }

  return (
    <div className="space-y-4 pb-6 pt-1" data-testid="gallery">
      <p className="chunky-sm flex gap-2 rounded-2xl bg-baby-blue/60 p-3 text-sm text-plum" data-testid="gallery-notice">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>This gallery lives only in this tab. Flushii never stores your photos, so <b>download what you love</b> — refreshing or closing the app clears it.</span>
      </p>

      <div className="flex gap-2" role="radiogroup" aria-label="Filter creations">
        {FILTERS.map((f) => <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)} role="radio" aria-checked={filter === f.id} data-testid={`filter-${f.id}`}>{f.label}</Chip>)}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={filter === "group" ? "bunny" : "camera"}
          title={items.length === 0 ? "Nothing here yet" : `No ${filter} strips yet`}
          body={filter === "group" ? "Finish a group booth and keep it here for this session." : "Make a photo strip and choose “Keep in session” to see it here. Download it to keep it forever."}
          action={<Link href={filter === "group" ? "/create?mode=group" : "/create"} className={buttonStyles({})}>{filter === "group" ? "Start a group booth" : "Create a strip"}</Link>}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3" data-testid="gallery-grid">
          {shown.map((c) => (
            <li key={c.id}>
              <button onClick={() => setOpenId(c.id)} data-testid="gallery-item" aria-label={`Open ${c.title}`} className="chunky-sm group relative block w-full overflow-hidden rounded-2xl bg-card p-2 text-left transition-transform active:translate-y-[2px]">
                <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-tint">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumbUrl} alt={c.title} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="mt-2 flex items-center gap-1.5 px-0.5">
                  <span className="min-w-0 flex-1 truncate font-display text-sm font-semibold">{c.title}</span>
                  {c.kind === "group" && <Users className="h-4 w-4 shrink-0 text-muted" aria-label="Group" />}
                </div>
                <div className="px-0.5 text-xs text-muted">{timeAgo(c.createdAt)}</div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open !== null} onClose={() => setOpenId(null)} title={open?.title} testId="gallery-viewer">
        {open && (
          <div className="space-y-4">
            <div className="flex max-h-[52dvh] justify-center overflow-auto rounded-2xl bg-tint p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={open.url} alt={open.title} data-testid="gallery-full" className="max-h-[48dvh] w-auto rounded-md object-contain" />
            </div>
            <p className="text-center font-pixel text-[13px] text-muted">{open.width} × {open.height}px · {timeAgo(open.createdAt)}</p>
            {open.session && (
              <div className="chunky-sm flex items-center gap-3 rounded-2xl bg-lavender p-3 text-plum" data-testid="gallery-session">
                <Users className="h-5 w-5" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">Group booth: {open.session.title}</div>
                  <div className="text-sm">{open.session.participants} {open.session.participants === 1 ? "person" : "people"} took part</div>
                </div>
                <ExternalLink className="h-4 w-4 opacity-0" aria-hidden />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={() => download(open)} data-testid="gallery-download"><Download className="h-5 w-5" />Download</Button>
              <Button variant="lavender" onClick={() => share(open)} data-testid="gallery-share"><Share2 className="h-5 w-5" />Share</Button>
            </div>
            <Button block variant="ghost" onClick={() => setConfirmDelete(true)} data-testid="gallery-delete"><Trash2 className="h-4 w-4" />Remove from this session</Button>
          </div>
        )}
      </Sheet>
      <ConfirmDialog open={confirmDelete} title="Remove this strip?" message="It will be cleared from this session. If you haven't downloaded it, it's gone for good." confirmLabel="Remove" onCancel={() => setConfirmDelete(false)} onConfirm={() => { if (open) remove(open.id); setOpenId(null); setConfirmDelete(false); toast.success("Removed"); }} />
    </div>
  );
}
