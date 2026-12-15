import { expect, test } from "@playwright/test";
import { png, startSolo } from "./helpers";

async function openCamera(page: import("@playwright/test").Page) {
  await page.getByTestId("slot-0").click();
  await page.getByTestId("source-camera").click();
  await expect(page.getByTestId("camera-booth")).toBeVisible();
}

test.describe("camera", () => {
  test("captures with the shutter, shows a retake/confirm review, and fills the slot", async ({ page }) => {
    await startSolo(page, "strip-2");
    await openCamera(page);
    await expect(page.getByTestId("camera-video")).toBeVisible();
    await expect.poll(() => page.getByTestId("camera-video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
    // timer cycles 3 → 5 → 10 → off
    const timer = page.getByTestId("camera-timer");
    await expect(timer).toContainText("3s");
    await timer.click(); await expect(timer).toContainText("5s");
    await timer.click(); await expect(timer).toContainText("10s");
    await timer.click(); await expect(timer).toContainText("off");

    await page.getByTestId("camera-shutter").click();
    await expect(page.getByTestId("camera-review")).toBeVisible();
    await page.getByTestId("camera-retake").click();
    await expect(page.getByTestId("camera-video")).toBeVisible();
    await page.getByTestId("camera-shutter").click();
    await page.getByTestId("camera-confirm").click();
    await expect(page.getByTestId("camera-booth")).toBeHidden();
    await expect(page.getByTestId("photo-progress")).toContainText("1 of 2");
  });

  test("runs a countdown before capturing", async ({ page }) => {
    await startSolo(page, "strip-2");
    await openCamera(page);
    await expect.poll(() => page.getByTestId("camera-video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
    await page.getByTestId("camera-shutter").click();
    await expect(page.getByTestId("camera-countdown")).toBeVisible();
    await expect(page.getByTestId("camera-countdown")).toContainText(/[123]/);
    await expect(page.getByTestId("camera-review")).toBeVisible({ timeout: 8000 });
  });

  test("booth mode takes every empty slot in one sequence", async ({ page }) => {
    await startSolo(page, "strip-2");
    await page.getByTestId("photobooth-mode").click();
    await expect.poll(() => page.getByTestId("camera-video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
    await page.getByTestId("camera-timer").click(); await page.getByTestId("camera-timer").click(); await page.getByTestId("camera-timer").click();
    await page.getByTestId("camera-shutter").click();
    await expect(page.getByTestId("camera-review")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("camera-confirm").click();
    await expect(page.getByTestId("photo-progress")).toContainText("2 of 2");
  });

  test("explains a denied camera permission and offers upload instead", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    await startSolo(page, "strip-2");
    await openCamera(page);
    const problem = page.getByTestId("camera-problem");
    await expect(problem).toContainText("Camera is blocked");
    await expect(problem).toContainText("Allow camera access");
    await page.getByTestId("camera-upload-fallback").waitFor();
    await page.getByTestId("camera-file-input").setInputFiles(png(1));
    await expect(page.getByTestId("camera-review")).toBeVisible();
    await page.getByTestId("camera-confirm").click();
    await expect(page.getByTestId("photo-progress")).toContainText("1 of 2");
  });

  test("handles browsers without camera support", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true }); });
    await startSolo(page, "strip-2");
    await openCamera(page);
    await expect(page.getByTestId("camera-problem")).toContainText(/can't open the camera|secure/);
    await expect(page.getByTestId("camera-shutter")).toBeDisabled();
    await expect(page.getByTestId("camera-upload")).toBeVisible();
  });

  test("handles a missing camera device", async ({ page }) => {
    await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("none", "NotFoundError")); });
    await startSolo(page, "strip-2");
    await openCamera(page);
    await expect(page.getByTestId("camera-problem")).toContainText("couldn't find a camera");
  });

  test("camera is only requested when the user opens it", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __gum: number }).__gum = 0;
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (c) => { (window as unknown as { __gum: number }).__gum++; return orig(c); };
    });
    await startSolo(page, "strip-2");
    expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(0);
    await openCamera(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBeGreaterThan(0);
  });
});
