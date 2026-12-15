import type { Composition } from "@/features/editor/model/types";
import { exportComposition, makeThumbnail, type ExportResult } from "@/features/export/exporter";
import { useMemoryGallery, type MemoryCreation } from "./memory-gallery";

/** Keeps the finished strip in this tab's memory (temporary gallery). Never uploaded anywhere. */
export async function keepInSession(
  comp: Composition,
  opts: { title: string; session?: { title: string; participants: number } | null; existing?: ExportResult },
): Promise<MemoryCreation> {
  const master = opts.existing && opts.existing.format === "strip" ? opts.existing : await exportComposition(comp, "strip", "png");
  const thumb = await makeThumbnail(master.blob);
  return useMemoryGallery.getState().add({
    kind: opts.session ? "group" : "solo",
    title: opts.title,
    format: "strip",
    type: master.type,
    width: master.width,
    height: master.height,
    blob: master.blob,
    thumb,
    session: opts.session ?? null,
  });
}
