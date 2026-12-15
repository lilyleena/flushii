/**
 * Pixel-art sticker library. Sprites are defined as tiny character grids (outline is generated
 * automatically), so they stay crisp at any size in both SVG (UI) and canvas (render/export).
 */

export type StickerCategory =
  | "hearts"
  | "stars"
  | "flowers"
  | "bows"
  | "faces"
  | "animals"
  | "pixel"
  | "seasonal";

export const CATEGORY_LABELS: Record<StickerCategory, string> = {
  hearts: "Hearts",
  stars: "Stars",
  flowers: "Flowers",
  bows: "Bows",
  faces: "Cute faces",
  animals: "Animals",
  pixel: "Pixel",
  seasonal: "Seasonal",
};

export const PALETTE: Record<string, string> = {
  k: "#34243F",
  p: "#FFB8D2",
  P: "#FFE3EE",
  r: "#FF6B9D",
  x: "#FF5A6E",
  y: "#FFD86B",
  Y: "#FFF3B8",
  o: "#FFA45B",
  w: "#FFFFFF",
  b: "#8FD3FF",
  B: "#D6EFFF",
  l: "#CDBBFF",
  L: "#A58BFF",
  g: "#8EE0A6",
  G: "#5BBF7E",
  n: "#B9835A",
  N: "#8A5A3C",
  c: "#FFF6E9",
  e: "#B7B3C7",
};

export interface Sprite {
  id: string;
  label: string;
  category: StickerCategory;
  /** full rows incl. outline, '.' = transparent */
  rows: string[];
  size: number;
}

const N = 11;
type Grid = string[][];
const blank = (): Grid => Array.from({ length: N }, () => Array<string>(N).fill("."));
const set = (g: Grid, x: number, y: number, ch: string) => {
  if (x >= 0 && y >= 0 && x < N && y < N) g[y][x] = ch;
};
const disc = (g: Grid, cx: number, cy: number, r: number, ch: string) => {
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.2) set(g, x, y, ch);
};
const ellipse = (g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string) => {
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05) set(g, x, y, ch);
};
const line = (g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string) => {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    set(g, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), ch);
  }
};

/** rows are the left half incl. centre column (6 chars) – mirrored to 11 wide */
function fromHalf(halves: string[]): Grid {
  const g = blank();
  halves.forEach((h, y) => {
    if (h.length !== 6) throw new Error(`sprite half-row must be 6 chars: "${h}"`);
    const left = h.split("");
    const full = [...left, ...left.slice(0, 5).reverse()];
    full.forEach((ch, x) => set(g, x, y, ch));
  });
  return g;
}

function outline(g: Grid): string[] {
  const W = N + 2;
  const out: string[][] = Array.from({ length: W }, () => Array<string>(W).fill("."));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y + 1][x + 1] = g[y][x];
  const filled = (x: number, y: number) => out[y]?.[x] !== undefined && out[y][x] !== ".";
  const res = out.map((r) => r.slice());
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++)
      if (out[y][x] === "." && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)))
        res[y][x] = "k";
  return res.map((r) => r.join(""));
}

const sprites: Sprite[] = [];
function add(
  id: string,
  label: string,
  category: StickerCategory,
  g: Grid,
  swap?: Record<string, string>,
) {
  const mapped = swap ? g.map((r) => r.map((c) => swap[c] ?? c)) : g;
  sprites.push({ id, label, category, rows: outline(mapped), size: N + 2 });
}

// ---------- hearts ----------
const heart = () =>
  fromHalf([".ppp..", "pPPppp", "pPpppp", "pppppp", "pppppp", ".ppppp", "..pppp", "...ppp", "....pp", ".....p"]);
add("heart-pink", "Pink heart", "hearts", heart());
add("heart-blue", "Blue heart", "hearts", heart(), { p: "b", P: "B" });
add("heart-lavender", "Lavender heart", "hearts", heart(), { p: "l", P: "w" });
add("heart-red", "Red heart", "hearts", heart(), { p: "x", P: "p" });

// ---------- stars ----------
const star = () =>
  fromHalf([".....y", "....yy", "....yY", "yyyyyy", ".yyyyy", "..yyyy", "..yyyy", ".yyyy.", ".yyy..", ".yy..."]);
add("star-yellow", "Yellow star", "stars", star());
add("star-pink", "Pink star", "stars", star(), { y: "p", Y: "P" });
add("star-blue", "Blue star", "stars", star(), { y: "b", Y: "B" });
const sparkle = () =>
  fromHalf([".....y", "....yy", "....yY", "...yyy", "..yyyy", "yyyyyY", "..yyyy", "...yyy", "....yy", "....yy", ".....y"]);
add("sparkle-yellow", "Sparkle", "stars", sparkle());
add("sparkle-lavender", "Lavender sparkle", "stars", sparkle(), { y: "l", Y: "w" });

// ---------- flowers ----------
function flower(petal: string, centre: string, petals: number, dist: number, pr: number) {
  const g = blank();
  for (let i = 0; i < petals; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / petals;
    disc(g, 5 + Math.cos(a) * dist, 5 + Math.sin(a) * dist, pr, petal);
  }
  disc(g, 5, 5, 1.7, centre);
  return g;
}
add("daisy", "Daisy", "flowers", flower("w", "y", 8, 3.5, 1.4));
add("sunflower", "Sunflower", "flowers", flower("y", "N", 8, 3.5, 1.4));
add("blossom", "Blossom", "flowers", flower("p", "y", 5, 2.9, 1.7));
{
  const g = blank();
  disc(g, 5, 3.4, 2.7, "p");
  set(g, 5, 0, "."); set(g, 5, 1, ".");
  ellipse(g, 5, 4, 1, 3, "P");
  line(g, 5, 6, 5, 10, "G");
  line(g, 5, 8, 8, 6, "g"); line(g, 5, 8, 2, 6, "g");
  disc(g, 3.7, 3.2, 0.8, "P");
  add("tulip", "Tulip", "flowers", g);
}

// ---------- bows ----------
const bow = () => {
  const g = blank();
  disc(g, 2.6, 5, 2.4, "p"); disc(g, 7.4, 5, 2.4, "p");
  set(g, 2, 4, "P"); set(g, 3, 4, "P"); set(g, 8, 4, "P"); set(g, 7, 4, "P");
  line(g, 4, 6, 3, 9, "p"); line(g, 6, 6, 7, 9, "p");
  disc(g, 5, 5, 1.3, "r");
  return g;
};
add("bow-pink", "Pink bow", "bows", bow());
add("bow-blue", "Blue bow", "bows", bow(), { p: "b", P: "B", r: "L" });
add("bow-lavender", "Lavender bow", "bows", bow(), { p: "l", P: "w", r: "L" });

// ---------- cute faces ----------
const face = (extra: (g: Grid) => void, tone = "y") => {
  const g = fromHalf([
    "...yyy", ".yyyyy", "yyyyyy", "yyyyyy", "yyyyyy", "yyyyyy", "yyyyyy", "yyyyyy", ".yyyyy", "...yyy",
  ]).map((r) => r.map((c) => (c === "y" ? tone : c)));
  extra(g);
  return g;
};
add("face-happy", "Happy", "faces", face((g) => {
  set(g, 3, 4, "k"); set(g, 3, 5, "k"); set(g, 7, 4, "k"); set(g, 7, 5, "k");
  set(g, 1, 6, "r"); set(g, 2, 6, "r"); set(g, 8, 6, "r"); set(g, 9, 6, "r");
  set(g, 4, 7, "k"); set(g, 5, 8, "k"); set(g, 6, 7, "k");
}));
add("face-love", "In love", "faces", face((g) => {
  set(g, 2, 4, "x"); set(g, 3, 4, "x"); set(g, 3, 5, "x"); set(g, 4, 4, "x");
  set(g, 6, 4, "x"); set(g, 7, 4, "x"); set(g, 7, 5, "x"); set(g, 8, 4, "x");
  set(g, 4, 7, "k"); set(g, 5, 7, "k"); set(g, 6, 7, "k");
}, "p"));
add("face-sleepy", "Sleepy", "faces", face((g) => {
  set(g, 2, 5, "k"); set(g, 3, 5, "k"); set(g, 7, 5, "k"); set(g, 8, 5, "k");
  set(g, 1, 6, "r"); set(g, 9, 6, "r");
  set(g, 5, 7, "k");
}, "B"));

// ---------- animals ----------
add("cat", "Kitty", "animals", fromHalf([
  ".pp...", "pPpp..", "pPpppp", "pppppp", "ppkppp", "ppkppp", "pppppr", "pppppp", ".ppppp", "..pppp",
]));
add("bunny", "Bunny", "animals", fromHalf([
  "..pp..", "..pP..", "..pP..", "..pp..", ".ppppp", "pppppp", "ppkppp", "ppkppp", "prrppr", ".ppppp", "..pppp",
]), { p: "w", P: "p", r: "p" });
add("bear", "Bear", "animals", fromHalf([
  "nnn...", "nNnnnn", "nnnnnn", "nnnnnn", "nnknnn", "nncccc", "ncccck", "nncccc", ".nnnnn", "..nnnn",
]));
add("chick", "Chick", "animals", fromHalf([
  "....yy", "...yyy", "..yyyy", ".yyyyy", "ykyyyy", "yyyyoo", "yyyyyo", "yyyyyy", ".yyyyy", "..o...",
]));

// ---------- pixel decorations ----------
add("camera", "Camera", "pixel", fromHalf([
  "...lll", "pppppp", "pppppp", "ppkkkk", "pkBBBB", "pkBBBw", "pkBBBB", "ppkkkk", "pppppp",
]));
add("cloud", "Cloud", "pixel", fromHalf([
  "....ww", "..wwww", ".wwwww", "wwwwww", "wBBBBB", ".BBBBB",
]));
add("crown", "Crown", "pixel", fromHalf([
  "y....y", "yy..yy", "yyyyyy", "yyyyyr", "yyyyyy", "oooooo",
]));
add("butterfly", "Butterfly", "pixel", fromHalf([
  "ll..k.", "lllllk", "lPllpk", "llllpk", ".lllpk", ".ppppk", "..pppk", "..p.pk",
]));
{
  const g = blank();
  disc(g, 5, 5, 2.8, "y");
  for (const [x, y] of [[5,0],[5,10],[0,5],[10,5],[1,1],[9,1],[1,9],[9,9]]) set(g, x, y, "o");
  for (const [x, y] of [[5,1],[5,9],[1,5],[9,5],[2,2],[8,2],[2,8],[8,8]]) set(g, x, y, "o");
  set(g, 4, 4, "k"); set(g, 6, 4, "k"); set(g, 4, 6, "r"); set(g, 6, 6, "r"); set(g, 5, 6, "k");
  add("sun", "Sun", "pixel", g);
}
add("mushroom", "Mushroom", "pixel", fromHalf([
  "...xxx", ".xwwxx", "xxwwxx", "xxxxxx", "xxxxww", "..cccc", "..ckcc", "..cccc", ".ccccc",
]));

// ---------- seasonal ----------
{
  const g = blank();
  line(g, 5, 0, 5, 10, "b"); line(g, 0, 5, 10, 5, "b");
  line(g, 1, 1, 9, 9, "b"); line(g, 9, 1, 1, 9, "b");
  set(g, 4, 1, "B"); set(g, 6, 1, "B"); set(g, 4, 9, "B"); set(g, 6, 9, "B");
  set(g, 1, 4, "B"); set(g, 1, 6, "B"); set(g, 9, 4, "B"); set(g, 9, 6, "B");
  disc(g, 5, 5, 1, "w");
  add("snowflake", "Snowflake", "seasonal", g);
}
{
  const g = blank();
  ellipse(g, 5, 6, 4.8, 3.5, "o");
  ellipse(g, 5, 6, 1.6, 3.4, "y");
  set(g, 5, 2, "G"); set(g, 5, 1, "G"); set(g, 6, 1, "G");
  set(g, 3, 5, "k"); set(g, 4, 5, "k"); set(g, 3, 4, "k"); set(g, 7, 5, "k"); set(g, 6, 5, "k"); set(g, 7, 4, "k");
  line(g, 3, 8, 7, 8, "k"); set(g, 4, 7, "k"); set(g, 6, 7, "k");
  add("pumpkin", "Pumpkin", "seasonal", g);
}
add("tree", "Tree", "seasonal", fromHalf([
  ".....y", ".....g", "....gg", "...ggg", "....gg", "...ggg", "..gxgg", ".ggggg", "gggggg", "....nn",
]));
add("ghost", "Ghost", "seasonal", fromHalf([
  "...www", ".wwwww", "wwwwww", "wwkwww", "wwkwww", "wpwwww", "wwwwkk", "wwwwww", "wwwwww", "ww.ww.",
]));
add("gift", "Gift", "seasonal", fromHalf([
  ".yy..y", "..yyyy", "LLLLLy", "LLLLLy", "llllly", "llllly", "llllly", "llllly", "llllly",
]));
{
  const g = blank();
  disc(g, 5, 7, 3.2, "w"); disc(g, 5, 3.4, 2.4, "w");
  for (let x = 3; x <= 7; x++) set(g, x, 1, "k");
  set(g, 4, 0, "k"); set(g, 5, 0, "k"); set(g, 6, 0, "k");
  set(g, 4, 3, "k"); set(g, 6, 3, "k"); set(g, 5, 4, "o");
  for (let x = 3; x <= 7; x++) set(g, x, 5, "x");
  set(g, 5, 7, "k"); set(g, 5, 8, "k");
  add("snowman", "Snowman", "seasonal", g);
}

export const SPRITES: Sprite[] = sprites;
export const SPRITE_MAP: Record<string, Sprite> = Object.fromEntries(sprites.map((s) => [s.id, s]));
export const STICKER_CATEGORIES = Object.keys(CATEGORY_LABELS) as StickerCategory[];

export function spritesIn(category: StickerCategory): Sprite[] {
  return SPRITES.filter((s) => s.category === category);
}

/** SVG data URI – used for UI previews (img tags, buttons). */
const svgCache = new Map<string, string>();
export function spriteToDataUri(id: string, tint?: string): string {
  const key = `${id}|${tint ?? ""}`;
  const hit = svgCache.get(key);
  if (hit) return hit;
  const sp = SPRITE_MAP[id];
  if (!sp) return "";
  let rects = "";
  sp.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === ".") { x++; continue; }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      rects += `<rect x="${x}" y="${y}" width="${run}" height="1" fill="${tint ?? PALETTE[ch] ?? "#000"}"/>`;
      x += run;
    }
  });
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sp.size} ${sp.size}" shape-rendering="crispEdges">${rects}</svg>`,
  )}`;
  svgCache.set(key, uri);
  return uri;
}

/** Canvas rendering – 1 cell = 1 px offscreen, scaled with smoothing disabled. */
const canvasCache = new Map<string, HTMLCanvasElement>();
export function spriteCanvas(id: string, tint?: string): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${id}|${tint ?? ""}`;
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const sp = SPRITE_MAP[id];
  if (!sp) return null;
  const c = document.createElement("canvas");
  c.width = c.height = sp.size;
  const ctx = c.getContext("2d")!;
  sp.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      ctx.fillStyle = tint ?? PALETTE[ch] ?? "#000";
      ctx.fillRect(x, y, 1, 1);
    }
  });
  canvasCache.set(key, c);
  return c;
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  id: string,
  cx: number,
  cy: number,
  size: number,
  rotationDeg = 0,
  tint?: string,
  alpha = 1,
) {
  const c = spriteCanvas(id, tint);
  if (!c) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, -size / 2, -size / 2, size, size);
  ctx.restore();
}
