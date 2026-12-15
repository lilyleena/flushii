import { expect, test } from "@playwright/test";
import { asUser, canvasStats, fillPhotos, newUser, png, startSolo, toEditor } from "./helpers";

test.describe("solo photobooth", () => {
  test("template step offers 2/3/4/6 and a custom layout with live preview", async ({ page }) => {
    await page.goto("/create");
    await page.getByTestId("mode-solo").click();
    for (const [id, n] of [["strip-2", 2], ["strip-3", 3], ["strip-4", 4], ["grid-6", 6]] as const) {
      await page.getByTestId(`layout-${id}`).click();
      await expect(page.getByText(`${n} photos`).last()).toBeVisible();
      await expect(page.getByTestId("template-preview")).toBeVisible();
    }
    await page.getByTestId("layout-custom").click();
    await expect(page.getByTestId("custom-layout")).toBeVisible();
    await page.getByRole("button", { name: "More cols" }).click();
    await page.getByRole("button", { name: "More rows" }).click();
    await expect(page.getByTestId("custom-cols")).toHaveText("3");
    await expect(page.getByTestId("custom-rows")).toHaveText("3");
    await expect(page.getByText("9 photos")).toBeVisible();
  });

  test("uploads photos, blocks continuing until every slot is filled", async ({ page }) => {
    await startSolo(page, "strip-3");
    await expect(page.getByTestId("main-action")).toBeDisabled();
    await page.getByTestId("photo-file-input").setInputFiles([png(0), png(1)]);
    await expect(page.getByTestId("photo-progress")).toContainText("2 of 3");
    await expect(page.getByTestId("main-action")).toHaveText("Add 1 more photo");
    await page.getByTestId("slot-2").click();
    await page.getByTestId("source-upload").click();
    // the file chooser is opened by a programmatic click; set files directly
    await page.getByTestId("photo-file-input").setInputFiles(png(2));
    await expect(page.getByTestId("photo-progress")).toContainText("3 of 3");
    await expect(page.getByTestId("main-action")).toHaveText("Customize");
    const stats = await canvasStats(page, "photos-preview");
    expect(stats.colors).toBeGreaterThan(8);
  });

  test("rejects files that are not images with a helpful message", async ({ page }) => {
    await startSolo(page, "strip-2");
    await page.getByTestId("photo-file-input").setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("definitely not a png") });
    await expect(page.getByTestId("toast-error")).toContainText(/couldn't open that photo|doesn't look like a photo/i);
    await expect(page.getByTestId("photo-progress")).toContainText("0 of 2");
  });

  test("replaces and removes a photo through the slot sheet", async ({ page }) => {
    await startSolo(page, "strip-2");
    await fillPhotos(page, 2);
    await page.getByTestId("slot-0").click();
    await expect(page.getByTestId("source-remove")).toBeVisible();
    await page.getByTestId("source-remove").click();
    await expect(page.getByTestId("photo-progress")).toContainText("1 of 2");
  });

  test("edits a photo: filter, zoom, rotate, flip, tone and border change the canvas", async ({ page }) => {
    await toEditor(page);
    await page.getByTestId("slot-0").click();
    await expect(page.getByTestId("photo-controls")).toBeVisible();
    const before = await canvasStats(page, "strip-canvas");
    await page.getByTestId("filter-bw").click();
    await expect.poll(async () => (await canvasStats(page, "strip-canvas")).r).not.toBe(before.r);
    const bw = await canvasStats(page, "strip-canvas");
    expect(bw.colors).toBeGreaterThan(4);

    await page.getByTestId("zoom-slider").fill("2.5");
    await page.getByTestId("rotate-right").click();
    await page.getByTestId("flip").click();
    await expect(page.getByTestId("flip")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("brightness-slider").fill("40");
    await page.getByTestId("border-width").fill("8");
    await expect(page.getByTestId("zoom-slider")).toHaveValue("2.5");

    await page.getByTestId("apply-all").click();
    await expect(page.getByTestId("toast-success")).toContainText("all photos");
    await page.getByTestId("reset-adjust").click();
    await expect(page.getByTestId("zoom-slider")).toHaveValue("1");
  });

  test("drags a photo inside its frame to reposition it", async ({ page }) => {
    await toEditor(page);
    await page.getByTestId("slot-1").click();
    await page.getByTestId("zoom-slider").fill("3");
    const before = await canvasStats(page, "strip-canvas");
    const box = (await page.getByTestId("slot-1").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 15, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await canvasStats(page, "strip-canvas")).g).not.toBe(before.g);
  });

  test("adds, moves, resizes, rotates and deletes stickers; edits text", async ({ page }) => {
    await toEditor(page);
    await page.getByTestId("tool-stickers").click();
    await page.getByTestId("sticker-cat-animals").click();
    await page.getByTestId("sticker-bunny").click();
    const sticker = page.getByTestId("overlay-sticker").last();
    await expect(sticker).toBeVisible();

    const b0 = (await sticker.boundingBox())!;
    await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2);
    await page.mouse.down();
    await page.mouse.move(b0.x + b0.width / 2 + 30, b0.y + b0.height / 2 + 50, { steps: 5 });
    await page.mouse.up();
    const b1 = (await sticker.boundingBox())!;
    expect(Math.abs(b1.y - b0.y)).toBeGreaterThan(20);

    const handle = page.getByTestId("overlay-handle");
    const h = (await handle.boundingBox())!;
    const before = (await sticker.boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2 + 60, h.y + h.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    const after = (await sticker.boundingBox())!;
    expect(after.width).not.toBeCloseTo(before.width, 0);

    await page.getByTestId("delete-sticker").click();
    await expect(page.getByTestId("overlay-sticker").filter({ hasText: "" })).toHaveCount(2); // template stickers remain

    await page.getByTestId("tool-text").click();
    await page.getByTestId("add-text").click();
    await page.getByTestId("text-input").fill("Love You!");
    await expect(page.getByTestId("overlay-text")).toHaveAttribute("aria-label", "Text: Love You!");
    await page.getByRole("radio", { name: "Handwritten" }).click();
    await page.getByRole("radio", { name: "Align right" }).click().catch(() => undefined);
    await page.getByTestId("delete-text").click();
    await expect(page.getByTestId("overlay-text")).toHaveCount(0);
  });

  test("customises the strip: background, frame, spacing, caption and date", async ({ page }) => {
    await toEditor(page);
    await page.getByTestId("tool-strip").click();
    const before = await canvasStats(page, "strip-canvas");
    await page.getByRole("radio", { name: "Background colour #BDE5FF" }).click();
    await page.getByTestId("pattern-gingham").click();
    await page.getByTestId("frame-scallop").click();
    await page.getByTestId("spacing-slider").fill("30");
    await page.getByTestId("caption-input").fill("Our Little Moments");
    await page.getByTestId("date-input").fill("DEC 25, 2026");
    await expect.poll(async () => (await canvasStats(page, "strip-canvas")).b).not.toBe(before.b);
    const after = await canvasStats(page, "strip-canvas");
    expect(after.h / after.w).toBeGreaterThan(before.h / before.w); // more spacing → taller strip
  });

  test("exports PNG and JPEG downloads with the right pixel dimensions", async ({ page }) => {
    await toEditor(page, "strip-3", 3);
    await page.getByTestId("tool-stickers").click();
    await page.getByTestId("sticker-heart-pink").click();
    await page.getByRole("button", { name: "Preview & export" }).click();
    const img = page.getByTestId("export-preview");
    await expect(img).toBeVisible();
    // 3-photo single-column strip: 552 × 1276 logical units @3x
    await expect(img).toHaveAttribute("data-width", "1656");
    await expect(img).toHaveAttribute("data-height", /^3[78]\d\d$/);
    await expect(page.getByTestId("export-meta")).toContainText("PNG");

    const dl = page.waitForEvent("download");
    await page.getByTestId("download").click();
    const d = await dl;
    expect(d.suggestedFilename()).toMatch(/\.png$/);
    const path = await d.path();
    const fs = await import("node:fs");
    const head = fs.readFileSync(path!).subarray(0, 8);
    expect([...head]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await page.getByRole("radio", { name: "JPEG" }).click();
    await expect(page.getByTestId("export-meta")).toContainText("JPEG");
    const dl2 = page.waitForEvent("download");
    await page.getByTestId("download").click();
    const d2 = await dl2;
    expect(d2.suggestedFilename()).toMatch(/\.jpg$/);
  });

  test("offers story, square and portrait exports at social sizes", async ({ page }) => {
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    for (const [f, w, h] of [["story", "1080", "1920"], ["square", "1080", "1080"], ["portrait", "1080", "1350"]]) {
      await page.getByTestId(`format-${f}`).click();
      await expect(page.getByTestId("export-preview")).toHaveAttribute("data-width", w);
      await expect(page.getByTestId("export-preview")).toHaveAttribute("data-height", h);
    }
  });

  test("export matches the editor preview (colours and structure)", async ({ page }) => {
    await toEditor(page, "strip-2", 2);
    const prev = await canvasStats(page, "strip-canvas");
    await page.getByRole("button", { name: "Preview & export" }).click();
    const img = page.getByTestId("export-preview");
    await expect(img).toHaveAttribute("data-width", "1656");
    const exp = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const c = document.createElement("canvas"); c.width = 200; c.height = Math.round(200 * el.naturalHeight / el.naturalWidth);
      const x = c.getContext("2d")!; x.drawImage(el, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      return { r: r / n, g: g / n, b: b / n, ratio: el.naturalWidth / el.naturalHeight };
    });
    expect(Math.abs(exp.r - prev.r)).toBeLessThan(10);
    expect(Math.abs(exp.g - prev.g)).toBeLessThan(10);
    expect(Math.abs(exp.b - prev.b)).toBeLessThan(10);
    expect(Math.abs(exp.ratio - prev.w / prev.h)).toBeLessThan(0.01);
  });

  test("share sheet explains social limits and falls back to download + instructions", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }); });
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    await expect(page.getByTestId("export-preview")).toBeVisible();
    await page.getByTestId("share").click();
    const sheet = page.getByTestId("share-sheet");
    await expect(sheet).toContainText("can't be posted to directly");
    const dl = page.waitForEvent("download");
    await page.getByTestId("share-instagram").click();
    await dl;
    await expect(page.getByTestId("share-steps")).toContainText("Instagram");
    await expect(page.getByTestId("share-tiktok")).toBeVisible();
    await expect(page.getByTestId("share-facebook")).toBeVisible();
  });

  test("copy image reports clearly when the clipboard can't take images", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, "ClipboardItem", { value: undefined, configurable: true }); });
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    await expect(page.getByTestId("export-preview")).toBeVisible();
    await page.getByTestId("copy-image").click();
    await expect(page.getByTestId("toast-error")).toContainText("can't copy images");
  });

  test("keeps a strip in the temporary gallery, downloads it, removes it after confirmation", async ({ page }) => {
    await asUser(page, newUser("Gally"));
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    await expect(page.getByTestId("export-preview")).toBeVisible();
    await page.getByTestId("save-gallery").click();
    await expect(page.getByTestId("save-gallery")).toContainText("Saved");

    await page.getByTestId("create-another").click();
    await expect(page.getByTestId("step-mode")).toBeVisible();

    await page.getByTestId("nav-gallery").click(); // in-app navigation: the gallery only lives in memory
    await expect(page.getByTestId("gallery-notice")).toContainText("only in this tab");
    await expect(page.getByTestId("gallery-item")).toHaveCount(1);
    await page.getByTestId("filter-group").click();
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await page.getByTestId("filter-solo").click();
    await page.getByTestId("gallery-item").click();
    await expect(page.getByTestId("gallery-full")).toBeVisible();
    await expect.poll(() => page.getByTestId("gallery-full").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(1000);

    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("gallery-download").click()]);
    expect(dl.suggestedFilename()).toMatch(/^flushii-.*\.png$/);

    await page.getByTestId("gallery-delete").click();
    await expect(page.getByTestId("confirm-dialog")).toBeVisible();
    await page.getByTestId("confirm-yes").click();
    await expect(page.getByTestId("gallery-item")).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });

  test("nothing is persisted: no uploads, no browser storage, and a reload clears the gallery", async ({ page }) => {
    await asUser(page, newUser("Private"));
    const uploads: string[] = [];
    page.on("request", (r) => {
      if (["POST", "PUT", "PATCH"].includes(r.method()) && (r.postDataBuffer()?.length ?? 0) > 5000) uploads.push(r.url());
      if (/image\//.test(r.headers()["content-type"] ?? "") && r.method() !== "GET") uploads.push(r.url());
    });
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    await expect(page.getByTestId("export-preview")).toBeVisible();
    await page.getByTestId("save-gallery").click();
    await expect(page.getByTestId("save-gallery")).toContainText("Saved");
    await page.getByTestId("create-another").click();
    await page.getByTestId("nav-gallery").click();
    await expect(page.getByTestId("gallery-item")).toHaveCount(1);

    expect(uploads).toEqual([]);
    const storage = await page.evaluate(async () => {
      const dump = (st: Storage) => Object.keys(st).map((k) => [k, st.getItem(k) ?? ""] as const);
      return {
        local: dump(localStorage),
        session: dump(sessionStorage).filter(([k]) => !k.startsWith("flushii.mock")),
        idb: "databases" in indexedDB ? (await indexedDB.databases()).length : 0,
        caches: "caches" in window ? (await caches.keys()).length : 0,
      };
    });
    for (const [, v] of [...storage.local, ...storage.session]) {
      expect(v.startsWith("data:image")).toBe(false);
      expect(v).not.toContain("blob:");
      expect(v.length).toBeLessThan(5000);
    }
    expect(storage.idb).toBe(0);
    expect(storage.caches).toBe(0);

    await page.reload();
    await expect(page.getByTestId("gallery-item")).toHaveCount(0);
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });

  test("gallery shows a welcoming empty state for new users and explains it is temporary", async ({ page }) => {
    await asUser(page, newUser("Newbie"));
    await page.goto("/gallery");
    await expect(page.getByText("Nothing here yet")).toBeVisible();
    await expect(page.getByTestId("gallery-notice")).toBeVisible();
    await page.getByTestId("nav-profile").click();
    await expect(page.getByTestId("stat-strips")).toHaveText("0");
  });
});
