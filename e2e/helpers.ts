import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** Minimal PNG encoder so tests need no binary fixtures. */
export function makePng(w = 320, h = 240, rgb: [number, number, number] = [255, 150, 190]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      const k = (x / w + y / h) / 2;
      raw[o] = Math.round(rgb[0] * (1 - k * 0.5));
      raw[o + 1] = Math.round(rgb[1] * (1 - k * 0.3));
      raw[o + 2] = Math.round(rgb[2] * (0.6 + k * 0.4));
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

export const png = (i = 0) => ({ name: `photo-${i}.png`, mimeType: "image/png", buffer: makePng(320, 240, ([[255, 150, 190], [150, 190, 255], [190, 150, 255], [150, 255, 190]] as const)[i % 4] as [number, number, number]) });

let counter = 0;
export interface TestUser { id: number; first_name: string; username: string }
export const newUser = (name: string): TestUser => ({ id: 100000 + Math.floor(Math.random() * 800000) + counter++, first_name: name, username: `${name.toLowerCase()}_e2e` });

/** Opens an isolated browser context that behaves as a given (mock) Telegram user. */
export async function userContext(browser: Browser, user: TestUser, extra: Parameters<Browser["newContext"]>[0] = {}): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["camera"], ...extra });
  await ctx.addInitScript((u) => sessionStorage.setItem("flushii.mockUserJson", JSON.stringify(u)), user);
  return ctx;
}

export async function asUser(page: Page, user: TestUser) {
  await page.addInitScript((u) => sessionStorage.setItem("flushii.mockUserJson", JSON.stringify(u)), user);
}

export const devAuth = (u: TestUser) => `dev ${Buffer.from(JSON.stringify(u)).toString("base64url")}`;

export function signInitData(user: object, botToken: string, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: "AAE-test", user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  params.set("hash", createHmac("sha256", secret).update(check).digest("hex"));
  return params.toString();
}

export const BOT_TOKEN = "123456:TEST_BOT_TOKEN_FOR_E2E";

/** Walks the solo flow up to the editor with N uploaded photos. */
export async function startSolo(page: Page, layout = "strip-3") {
  await page.goto("/create");
  await page.getByTestId("mode-solo").click();
  await page.getByTestId(`layout-${layout}`).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("step-photos")).toBeVisible();
}

export async function fillPhotos(page: Page, n: number) {
  await page.getByTestId("photo-file-input").setInputFiles(Array.from({ length: n }, (_, i) => png(i)));
  await expect(page.getByTestId("photo-progress")).toContainText(`${n} of ${n}`);
}

export async function toEditor(page: Page, layout = "strip-3", n = 3) {
  await startSolo(page, layout);
  await fillPhotos(page, n);
  await page.getByRole("button", { name: "Customize" }).click();
  await expect(page.getByTestId("editor")).toBeVisible();
}

/** Mean RGB + non-uniformity of a canvas, to assert it actually rendered. */
export async function canvasStats(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, n = 0; const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 40) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); }
    return { w: c.width, h: c.height, r: r / n, g: g / n, b: b / n, colors: seen.size };
  });
}
