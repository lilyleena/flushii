"use client";
import { Check, Copy, Download, FolderHeart, Plus, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, Segmented } from "@/components/ui/Controls";
import { Loader } from "@/components/ui/Pixel";
import { toast } from "@/components/ui/Toast";
import { EXPORT_FORMATS } from "@/features/editor/render/render";
import { useBoothStore } from "@/features/editor/store/booth-store";
import type { ExportFormat, ImageType } from "@/features/editor/model/types";
import { copyImage, downloadBlob } from "@/features/export/delivery";
import { exportComposition, fileNameFor, formatBytes, type ExportResult } from "@/features/export/exporter";
import { keepInSession } from "@/features/gallery/save";
import { useMemoryPhotos } from "@/features/group/memory-photos";
import { haptic } from "@/features/telegram/haptics";
import { errorMessage } from "@/services/http";
import { useMeStore } from "@/services/me-store";
import { ShareSheet } from "./ShareSheet";

export function ExportStep({ onCreateAnother }: { onCreateAnother: () => void }) {
  const comp = useBoothStore((s) => s.composition);
  const session = useBoothStore((s) => s.session);
  const savedId = useBoothStore((s) => s.savedCreationId);
  const markSaved = useBoothStore((s) => s.markSaved);
  const prefs = useMeStore((s) => s.prefs);
  const [format, setFormat] = useState<ExportFormat>("strip");
  const [type, setType] = useState<ImageType>(prefs.exportType);
  const [quality, setQuality] = useState<2 | 3>(3);
  const [result, setResult] = useState<(ExportResult & { url: string }) | null>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const title = session?.title ?? comp.style.caption ?? "strip";

  useEffect(() => {
    const my = ++seq.current;
    setRendering(true);
    setError(null);
    const t = setTimeout(async () => {
      try {
        let r: ExportResult;
        try { r = await exportComposition(comp, format, type, quality); }
        catch { r = await exportComposition(comp, format, type, 1.5); }
        if (my !== seq.current) return;
        setResult((prev) => { if (prev) URL.revokeObjectURL(prev.url); return { ...r, url: URL.createObjectURL(r.blob) }; });
      } catch (e) {
        if (my === seq.current) setError(errorMessage(e, "We couldn't render your strip. Try the Standard quality."));
      } finally {
        if (my === seq.current) setRendering(false);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [comp, format, type, quality]);

  /** Keeps the finished strip in this tab's memory (the temporary gallery). Nothing is uploaded. */
  const keep = useCallback(async (): Promise<boolean> => {
    if (savedId) return true;
    if (saving) return false;
    setSaving(true);
    try {
      const people = useMemoryPhotos.getState().byToken[session?.token ?? ""];
      const c = await keepInSession(comp, {
        title,
        session: session ? { title: session.title, participants: Math.max(1, Object.keys(people ?? {}).length) } : null,
        existing: result ?? undefined,
      });
      markSaved(c.id);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't keep this in your session."));
      return false;
    } finally {
      setSaving(false);
    }
  }, [savedId, saving, comp, session, title, result, markSaved]);

  async function onDownload() {
    if (!result) return;
    haptic.impact("medium");
    const name = fileNameFor(title, result.format, result.type);
    if (downloadBlob(result.blob, name) === "downloaded") toast.success("Your photo strip is downloading");
  }

  async function onCopy() {
    if (!result) return;
    try {
      const png = result.type === "png" ? result.blob : (await exportComposition(comp, format, "png", quality)).blob;
      if (await copyImage(png)) toast.success("Image copied. Paste it anywhere!");
      else toast.error("Your browser can't copy images. Use Download instead.");
    } catch (e) { toast.error(errorMessage(e)); }
  }

  async function onSave() {
    if (await keep()) { haptic.notify("success"); toast.success("Kept in this session's gallery"); }
  }

  const fmt = EXPORT_FORMATS[format];
  const saved = !!savedId;

  return (
    <div className="space-y-4 pt-1" data-testid="step-export">
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">Looking good!</h2>
        <p className="mt-1 text-muted">This is exactly what you&apos;ll get.</p>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Export size">
        {(Object.keys(EXPORT_FORMATS) as ExportFormat[]).map((f) => (
          <Chip key={f} active={format === f} onClick={() => setFormat(f)} role="radio" aria-checked={format === f} data-testid={`format-${f}`}>{EXPORT_FORMATS[f].label}</Chip>
        ))}
      </div>

      <div className="chunky relative rounded-3xl bg-tint p-3">
        <div className="flex min-h-[280px] items-center justify-center">
          {result ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={result.url}
              alt="Your finished photo strip"
              data-testid="export-preview"
              data-width={result.width}
              data-height={result.height}
              className="max-h-[52dvh] w-auto max-w-full rounded-md shadow-[0_6px_0_rgba(52,36,63,.2)]"
              style={{ opacity: rendering ? 0.5 : 1 }}
            />
          ) : error ? null : <Loader label="Developing your photos" />}
          {rendering && result && <span className="absolute right-4 top-4 rounded-full border-2 border-ink bg-card px-3 py-1 font-pixel text-xs" role="status">rendering…</span>}
        </div>
        {error && <p role="alert" className="text-center font-semibold text-[#c0344a]">{error}</p>}
        {result && (
          <p className="mt-2 text-center font-pixel text-[13px] text-muted" data-testid="export-meta">
            {result.width} × {result.height}px · {formatBytes(result.blob.size)} · {result.type.toUpperCase()} · {fmt.hint}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Segmented<ImageType> label="File type" value={type} onChange={setType} options={[{ value: "png", label: "PNG" }, { value: "jpeg", label: "JPEG" }]} />
        <Segmented<2 | 3> label="Quality" value={quality} onChange={setQuality} options={[{ value: 2, label: "Standard" }, { value: 3, label: "High" }]} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" onClick={onDownload} disabled={!result || rendering} className="col-span-2" data-testid="download"><Download className="h-5 w-5" />Download photo strip</Button>
        <Button variant="lavender" onClick={() => setShareOpen(true)} disabled={!result} data-testid="share"><Share2 className="h-5 w-5" />Share</Button>
        <Button variant="blue" onClick={onCopy} disabled={!result || rendering} data-testid="copy-image"><Copy className="h-5 w-5" />Copy image</Button>
        <Button variant="secondary" className="px-3 text-[15px]" onClick={onSave} loading={saving} disabled={!result || saved} data-testid="save-gallery">
          {saved ? <><Check className="h-5 w-5" />Saved</> : <><FolderHeart className="h-5 w-5" />Keep in session</>}
        </Button>
        <Button variant="secondary" className="px-3 text-[15px]" onClick={onCreateAnother} data-testid="create-another"><Plus className="h-5 w-5" />Create another</Button>
      </div>
      <p className="text-center text-sm text-muted">Download to keep it: Flushii never stores your photos. &ldquo;Keep in session&rdquo; only holds it in this tab until you close or refresh. If a download doesn&apos;t start, press and hold the image above and choose Save.</p>

      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        render={async (f) => (result && f === format ? result : exportComposition(comp, f, type === "png" ? "png" : "jpeg", quality))}
        filename={(r) => fileNameFor(title, r.format, r.type)}
      />
    </div>
  );
}
