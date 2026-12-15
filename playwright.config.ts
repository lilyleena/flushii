import { defineConfig } from "@playwright/test";

const PORT = 3100;
const env = {
  NEXT_DIST_DIR: ".next-e2e",
  NEXT_PUBLIC_ENABLE_MOCK: "1",
  ALLOW_DEV_AUTH: "1",
  TELEGRAM_BOT_TOKEN: "123456:TEST_BOT_TOKEN_FOR_E2E",
  FLUSHII_MEMORY_ONLY: "1",
  NEXT_PUBLIC_ICE_SERVERS: "[]", // hermetic: host candidates only, no STUN
  HOST_GRACE_MS: "4000",
  NODE_ENV: "production",
  PORT: String(PORT),
};

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    permissions: ["camera", "clipboard-read", "clipboard-write"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--disable-features=WebRtcHideLocalIpsWithMdns"] },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm exec next build && pnpm exec tsx server.ts",
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env,
  },
});
