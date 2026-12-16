import { expect, test } from "@playwright/test";
import { BOT_TOKEN, signInitData, toEditor } from "./helpers";

// Telegram's mobile webviews can't download blob: URLs, so Download must open an in-app save screen.
for (const platform of ["ios", "android"]) {
  test(`download in Telegram (${platform}) opens a save screen that Back and Close dismiss`, async ({ page }) => {
    const user = { id: 515151, first_name: "Phone" };
    await page.addInitScript(({ initData, user, platform }) => {
      const backs: (() => void)[] = [];
      // stand-in for Telegram's native MainButton
      const mains: (() => void)[] = [];
      const main = document.createElement("button");
      main.style.cssText = "position:fixed;left:0;right:0;bottom:0;height:40px;z-index:60;display:none";
      main.onclick = () => [...mains].forEach((f) => f());
      document.addEventListener("DOMContentLoaded", () => document.body.appendChild(main));
      const noop = () => undefined;
      const w = window as unknown as { Telegram: unknown; __tgBack: () => void };
      w.__tgBack = () => backs.forEach((f) => f());
      w.Telegram = {
        WebApp: {
          initData, initDataUnsafe: { user }, version: "8.0", platform, colorScheme: "light", themeParams: {},
          isExpanded: true, viewportStableHeight: 844,
          ready: noop, expand: noop, close: noop, isVersionAtLeast: () => true, onEvent: noop, offEvent: noop,
          openLink: noop, openTelegramLink: noop,
          BackButton: { isVisible: false, show: noop, hide: noop, onClick: (f: () => void) => backs.push(f), offClick: (f: () => void) => backs.splice(backs.indexOf(f) >>> 0, 1) },
          MainButton: {
            show: noop, hide: () => { main.style.display = "none"; }, showProgress: noop, hideProgress: noop,
            onClick: (f: () => void) => mains.push(f), offClick: (f: () => void) => { mains.splice(mains.indexOf(f) >>> 0, 1); },
            setParams: (p: { text?: string }) => { main.textContent = p.text ?? ""; main.style.display = "block"; },
          },
        },
      };
    }, { initData: signInitData(user, BOT_TOKEN), user, platform });

    let downloads = 0;
    page.on("download", () => downloads++);
    await toEditor(page, "strip-2", 2);
    await page.getByRole("button", { name: "Preview & export" }).click();
    await expect(page.getByTestId("export-preview")).toBeVisible();
    const url = page.url();

    await page.getByTestId("download").click();
    await expect(page.getByTestId("save-overlay-image")).toBeVisible();
    await expect(page.getByTestId("save-overlay-image")).toHaveAttribute("src", /^data:image\/(png|jpeg)/);
    await page.evaluate(() => (window as unknown as { __tgBack: () => void }).__tgBack());
    await expect(page.getByTestId("save-overlay")).toBeHidden();
    await expect(page.getByTestId("step-export")).toBeVisible();

    await page.getByTestId("download").click();
    await page.getByTestId("save-overlay-close").click();
    await expect(page.getByTestId("save-overlay")).toBeHidden();
    expect(page.url()).toBe(url);
    expect(downloads).toBe(0);
  });
}
