"use client";
import { motion } from "framer-motion";
import { Camera, Users } from "lucide-react";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/Button";
import { EmptyState, PixelIcon } from "@/components/ui/Pixel";
import { StripCanvas } from "@/features/editor/components/StripCanvas";
import { createComposition } from "@/features/editor/model/defaults";
import { COLLECTIONS, TEMPLATES, buildTemplateStyle, type Template } from "@/features/editor/model/templates";
import type { Overlay } from "@/features/editor/model/types";
import { useMemoryGallery } from "@/features/gallery/memory-gallery";
import { useMemo } from "react";
import { HeroStrips } from "./HeroStrips";

const NO_ASSETS = {};
function TemplateCard({ t }: { t: Template }) {
  const comp = useMemo(() => createComposition(t.id, t.layout, buildTemplateStyle(t), t.overlays as Overlay[]), [t]);
  return (
    <Link href={`/create?template=${t.id}`} data-testid={`template-${t.id}`} className="chunky-sm flex w-[132px] shrink-0 flex-col gap-2 rounded-2xl bg-card p-2.5 transition-transform active:translate-y-[2px]">
      <div className="flex h-[168px] items-center justify-center overflow-hidden rounded-xl bg-tint">
        <div className="w-[78px]"><StripCanvas composition={comp} assets={NO_ASSETS} placeholders testId={`tpl-${t.id}`} /></div>
      </div>
      <div className="px-0.5">
        <div className="font-display font-semibold leading-tight">{t.name}</div>
        <div className="text-xs text-muted">{t.blurb}</div>
      </div>
    </Link>
  );
}

export function HomePage() {
  const recent = useMemoryGallery((s) => s.items);
  const latest = recent.slice(0, 6);

  return (
    <div className="space-y-7 pb-6 pt-1" data-testid="home">
      <section className="relative overflow-hidden rounded-[28px] border-2 border-ink bg-soft-pink px-5 pb-6 pt-4 shadow-[0_5px_0_0_var(--ink)]">
        <div className="dots-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative">
          <HeroStrips />
          <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-center font-display text-[2rem] font-bold leading-[1.05] text-plum">
            Little moments,<br />big memories.
          </motion.h2>
          <p className="mx-auto mt-2 max-w-[28ch] text-center text-[17px] text-plum/80">Create cute photo strips and make memories together.</p>
          <div className="mt-5 grid gap-3">
            <Link href="/create" data-testid="cta-create" className={buttonStyles({ size: "lg", block: true })}><Camera className="h-5 w-5" />Create Photo Strip</Link>
            <Link href="/create?mode=group" data-testid="cta-invite" className={buttonStyles({ size: "md", block: true, variant: "secondary" })}><Users className="h-5 w-5" />Invite Friends</Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="featured">
        <div className="mb-2 flex items-end justify-between">
          <h3 id="featured" className="font-display text-xl font-semibold">Featured templates</h3>
          <PixelIcon name="sparkle-yellow" size={20} className="anim-twinkle" />
        </div>
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
          {TEMPLATES.filter((t) => t.collection !== "seasonal").map((t) => <TemplateCard key={t.id} t={t} />)}
        </div>
      </section>

      <section aria-labelledby="seasonal">
        <h3 id="seasonal" className="mb-2 font-display text-xl font-semibold">{COLLECTIONS[2].label} collection</h3>
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
          {TEMPLATES.filter((t) => t.collection === "seasonal").map((t) => <TemplateCard key={t.id} t={t} />)}
        </div>
      </section>

      <section aria-labelledby="recent">
        <div className="mb-2 flex items-end justify-between">
          <h3 id="recent" className="font-display text-xl font-semibold">Made this session</h3>
          {latest.length > 0 && <Link href="/gallery" className="font-semibold underline underline-offset-4">See all</Link>}
        </div>
        {latest.length === 0 ? (
          <EmptyState icon="camera" title="Your first strip awaits" body="Snap a few photos. Flushii never stores them, so download what you love." />
        ) : (
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2" data-testid="recent-list">
            {latest.map((c) => (
              <Link key={c.id} href="/gallery" className="chunky-sm w-[104px] shrink-0 overflow-hidden rounded-xl bg-card p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.thumbUrl} alt={c.title} className="h-[150px] w-full rounded-md object-cover object-top" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
