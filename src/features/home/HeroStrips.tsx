import { PixelIcon } from "@/components/ui/Pixel";
import { cn } from "@/lib/utils";

const STRIPS = [
  { rot: "-rotate-6", bg: "bg-pink", panels: ["face-happy", "bunny", "heart-lavender"], x: "translate-y-3" },
  { rot: "rotate-2", bg: "bg-lavender", panels: ["cat", "star-yellow", "bear"], x: "-translate-y-2" },
  { rot: "rotate-[8deg]", bg: "bg-baby-blue", panels: ["chick", "blossom", "face-love"], x: "translate-y-4" },
];

/** Cute hero illustration made of CSS photo strips with pixel stickers. */
export function HeroStrips() {
  return (
    <div className="relative flex h-[232px] items-center justify-center gap-3" aria-hidden data-testid="hero-strips">
      {STRIPS.map((s, i) => (
        <div key={i} className={cn("chunky-sm flex w-[84px] flex-col gap-1.5 rounded-[3px] p-1.5 pb-3 shadow-[0_6px_0_rgba(52,36,63,.2)]", s.bg, s.rot, s.x, i === 1 && "anim-bob")}>
          {s.panels.map((p, j) => (
            <div key={j} className="flex aspect-[4/3] items-center justify-center rounded-[2px] border-2 border-ink bg-card">
              <PixelIcon name={p} size={36} />
            </div>
          ))}
          <div className="text-center font-pixel text-[9px] leading-none text-plum">SNAPIBOOTH</div>
        </div>
      ))}
      <PixelIcon name="sparkle-yellow" size={26} className="anim-twinkle absolute left-1 top-3" />
      <PixelIcon name="star-pink" size={20} className="anim-twinkle absolute right-2 top-1 [animation-delay:.9s]" />
      <PixelIcon name="heart-pink" size={20} className="anim-bob absolute bottom-2 left-6" />
      <PixelIcon name="sparkle-lavender" size={18} className="anim-twinkle absolute bottom-3 right-6 [animation-delay:1.5s]" />
    </div>
  );
}
