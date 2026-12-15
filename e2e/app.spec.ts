import { expect, test } from "@playwright/test";
import { asUser, newUser } from "./helpers";

test.describe("shell & navigation", () => {
  test("opens the app with the hero and primary actions", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Little moments/ })).toBeVisible();
    await expect(page.getByText("Create cute photo strips and make memories together.")).toBeVisible();
    await expect(page.getByTestId("cta-create")).toBeVisible();
    await expect(page.getByTestId("cta-invite")).toBeVisible();
    await expect(page.getByTestId("hero-strips")).toBeVisible();
    await expect(page.getByTestId("template-pink-pop")).toBeVisible();
  });

  test("navigates between all main sections", async ({ page }) => {
    await page.goto("/");
    for (const [tab, heading] of [
      ["create", "Who's in the booth?"],
      ["group", "Booths with friends"],
      ["gallery", null],
      ["profile", null],
    ] as const) {
      await page.getByTestId(`nav-${tab}`).click();
      await expect(page.getByTestId(`nav-${tab}`)).toHaveAttribute("aria-current", "page");
      if (heading) await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }
    await expect(page.getByTestId("profile")).toBeVisible();
    await page.getByTestId("nav-home").click();
    await expect(page.getByTestId("home")).toBeVisible();
  });

  test("featured template deep-links into the create flow", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("template-valentine").click();
    await expect(page.getByTestId("step-mode")).toBeVisible();
    await page.getByTestId("mode-solo").click();
    await expect(page.getByTestId("theme-valentine")).toHaveAttribute("aria-pressed", "true");
  });

  test("home shows an empty state for a new user", async ({ page }) => {
    await asUser(page, newUser("Fresh"));
    await page.goto("/");
    await expect(page.getByText("Your first strip awaits")).toBeVisible();
  });
});

test.describe("Telegram mock mode", () => {
  test("uses a mock Telegram identity outside Telegram", async ({ page }) => {
    const u = newUser("Mocky");
    await asUser(page, u);
    await page.goto("/profile");
    await expect(page.getByTestId("profile-name")).toHaveText("Mocky");
    await expect(page.getByTestId("profile-username")).toHaveText(`@${u.username}`);
    await expect(page.getByTestId("mock-user-select")).toBeVisible();
    await expect(page.getByText("Development mock identity")).toBeVisible();
  });

  test("shows the in-app back button and main action bar instead of Telegram's", async ({ page }) => {
    await page.goto("/create");
    await page.getByTestId("mode-solo").click();
    await expect(page.getByTestId("back-button")).toBeVisible();
    await expect(page.getByTestId("main-action")).toHaveText("Continue");
    await page.getByTestId("back-button").click();
    await expect(page.getByTestId("step-mode")).toBeVisible();
  });
});

test.describe("responsive layout", () => {
  for (const width of [320, 390, 430]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await expect(page.getByTestId("home")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await expect(page.getByTestId("nav-profile")).toBeInViewport();
    });
  }

  test("stays a centred phone-width column on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const box = await page.locator("main").boundingBox();
    expect(box!.width).toBeLessThanOrEqual(480);
    expect(box!.x).toBeGreaterThan(300);
  });

  test("touch targets in the bottom nav are at least 44px", async ({ page }) => {
    await page.goto("/");
    for (const t of ["home", "create", "group", "gallery", "profile"]) {
      const b = await page.getByTestId(`nav-${t}`).boundingBox();
      expect(b!.height).toBeGreaterThanOrEqual(44);
      expect(b!.width).toBeGreaterThanOrEqual(44);
    }
  });
});
