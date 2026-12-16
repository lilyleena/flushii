import { expect, test, type Browser, type Page } from "@playwright/test";
import { BOT_TOKEN, canvasStats, devAuth, newUser, png, signInitData, userContext, type TestUser } from "./helpers";

async function createBooth(page: Page, title = "Besties night", layout = "strip-4") {
  await page.goto("/create");
  await page.getByTestId("mode-group").click();
  await page.getByTestId(`layout-${layout}`).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("step-group")).toBeVisible();
  if (title) await page.getByTestId("group-title").fill(title);
  await page.getByTestId("add-own-photo").click();
  await page.getByTestId("source-upload").click();
  await page.getByTestId("photo-file-input").setInputFiles(png(0));
  await page.getByTestId("main-action").click();
  return page;
}

async function boothToken(page: Page) {
  await page.waitForURL(/\/group\/[A-Za-z0-9_-]{16,}/);
  return page.url().split("/group/")[1];
}

/** claim a slot and send a photo; resolves once the host has confirmed it */
async function takeSlot(page: Page, index: number, i = 1) {
  await page.getByTestId(`room-slot-${index}`).click();
  await expect(page.getByTestId("slot-source")).toBeVisible();
  await page.getByTestId("room-upload").click();
  await page.getByTestId("session-file-input").setInputFiles(png(i));
  await expect(page.getByTestId("photo-prep")).toBeVisible();
  await page.getByTestId("prep-confirm").click();
  await expect(page.getByTestId("photo-prep")).toBeHidden({ timeout: 20_000 });
}

async function join(browser: Browser, user: TestUser, token: string) {
  const ctx = await userContext(browser, user);
  const page = await ctx.newPage();
  await page.goto(`/join/${token}`);
  return { ctx, page };
}

/** records any request that could carry image bytes to a server */
function watchUploads(page: Page) {
  const found: string[] = [];
  page.on("request", (r) => {
    const big = (r.postDataBuffer()?.length ?? 0) > 20_000;
    const img = /^(image\/|multipart\/)/.test(r.headers()["content-type"] ?? "");
    if (["POST", "PUT", "PATCH"].includes(r.method()) && (big || img)) found.push(`${r.method()} ${r.url()}`);
  });
  return found;
}

test.describe("group booth", () => {
  test("validates the form, creates a booth and shows invite options", async ({ page }) => {
    await page.goto("/create");
    await page.getByTestId("mode-group").click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByTestId("main-action").click();
    await expect(page.getByText("Give your booth a name")).toBeVisible();
    await expect(page.getByTestId("privacy-note")).toContainText("never stored on a server");

    await createBooth(page, "Winter trip");
    const token = await boothToken(page);
    await expect(page.getByTestId("session-title")).toHaveText("Winter trip");
    await expect(page.getByTestId("progress-text")).toContainText("1 out of 4 memories completed");
    await expect(page.getByTestId("session-room")).toHaveAttribute("data-role", "creator");
    await expect(page.getByTestId("host-memory-note")).toContainText("Keep this tab open");

    await page.getByTestId("invite-friends").click();
    await expect(page.getByTestId("invite-url")).toHaveValue(new RegExp(`/join/${token}$`));
    await expect(page.getByTestId("invite-qr")).toBeVisible();
    await page.getByTestId("copy-link").click();
    await expect(page.getByTestId("toast-success")).toContainText("copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/join/${token}`);
    await expect(page.getByTestId("share-telegram-invite")).toBeVisible();
  });

  test("invitation tokens are unguessable and the public view hides internal ids and photos", async ({ page, request }) => {
    const alice = newUser("Alice");
    await page.addInitScript((u) => sessionStorage.setItem("flushii.mockUserJson", JSON.stringify(u)), alice);
    await createBooth(page);
    const token = await boothToken(page);
    expect(token.length).toBeGreaterThanOrEqual(22);
    const body = await (await request.get(`/api/sessions/${token}`)).text();
    expect(body).not.toContain(String(alice.id));
    expect(body).not.toContain('"creatorId"');
    expect(body).not.toMatch(/photoUrl":"\/api\/photos|data:image|blob:/);
  });

  test("owner-held session: friends join, send photos peer-to-peer, owner sees them live, exports, ends session", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob"), cara = newUser("Cara");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    const uploads = watchUploads(ap);
    await createBooth(ap, "Triple threat", "strip-3");
    const token = await boothToken(ap);
    await expect(ap.getByTestId("live-status")).toHaveAttribute("data-live", "live");

    // Bob opens the invitation in a separate browser context
    const b = await join(browser, bob, token);
    uploads.push(...[] as string[]);
    const bobUploads = watchUploads(b.page);
    await expect(b.page.getByTestId("session-title")).toHaveText("Triple threat");
    await expect(b.page.getByTestId("session-room").getByText("Alice").first()).toBeVisible();
    await expect(b.page.getByTestId("progress-text")).toContainText("1 out of 3");
    await expect(b.page.getByTestId("session-room")).toHaveAttribute("data-role", "visitor");
    await b.page.getByTestId("join-button").click();
    await expect(b.page.getByTestId("session-room")).toHaveAttribute("data-role", "participant");
    await expect(b.page.getByTestId("guest-privacy-note")).toContainText("not to our servers");
    await expect(ap.getByTestId("participant")).toHaveCount(2); // creator sees Bob without refreshing

    const before = await canvasStats(ap, "session-strip");
    await takeSlot(b.page, 1);
    // Bob's photo arrived in Alice's browser (live, no refresh) and is drawn from her memory
    await expect(ap.getByTestId("progress-text")).toContainText("2 out of 3", { timeout: 10_000 });
    await expect(ap.getByTestId("room-slot-1")).toHaveAttribute("data-state", "completed");
    await expect.poll(async () => (await canvasStats(ap, "session-strip")).colors).not.toBe(before.colors);
    await expect(b.page.getByTestId("progress-text")).toContainText("2 out of 3");

    // Cara joins by tapping a slot, reserves it, and Alice sees "reserved" before the photo lands
    const c = await join(browser, cara, token);
    await c.page.getByTestId("room-slot-2").click();
    await expect(ap.getByTestId("room-slot-2")).toHaveAttribute("data-state", "reserved", { timeout: 10_000 });
    await c.page.getByTestId("room-upload").click();
    await c.page.getByTestId("session-file-input").setInputFiles(png(2));
    await c.page.getByTestId("prep-confirm").click();

    await expect(ap.getByTestId("progress-text")).toContainText("3 out of 3", { timeout: 15_000 });
    await expect(ap.getByTestId("celebration")).toBeVisible();
    await expect(ap.getByTestId("finish-strip")).toBeVisible();
    await expect(c.page.getByTestId("complete-note")).toBeVisible();

    // Alice exports from her in-memory photos and keeps it in the temporary gallery
    await ap.getByTestId("finish-strip").click();
    await expect(ap.getByTestId("editor")).toBeVisible();
    await ap.getByRole("button", { name: "Preview & export" }).click();
    await expect(ap.getByTestId("export-preview")).toHaveAttribute("data-width", "1656");
    const [dl] = await Promise.all([ap.waitForEvent("download"), ap.getByTestId("download").click()]);
    expect(dl.suggestedFilename()).toMatch(/^flushii-/);
    await ap.getByTestId("save-gallery").click();
    await expect(ap.getByTestId("save-gallery")).toContainText("Saved");
    await ap.goBack(); // back to the room (client-side, in-memory photos survive)
    await expect(ap.getByTestId("session-room")).toBeVisible();
    await ap.getByTestId("back-button").click();
    await ap.getByTestId("nav-gallery").click();
    await ap.getByTestId("filter-group").click();
    await expect(ap.getByTestId("gallery-item")).toHaveCount(1);
    await ap.getByTestId("gallery-item").click();
    await expect(ap.getByTestId("gallery-session")).toContainText("Triple threat");
    await ap.keyboard.press("Escape");

    // back to the room (client-side navigation keeps the in-memory photos), then end the session
    await ap.getByTestId("nav-group").click();
    await ap.getByTestId("session-item").first().click();
    await expect(ap.getByTestId("session-room")).toBeVisible();
    await expect(ap.getByTestId("room-slot-1")).toHaveAttribute("data-state", "completed");
    await ap.getByTestId("close-session").click();
    await expect(ap.getByTestId("confirm-dialog")).toContainText("aren't stored anywhere else");
    await ap.getByTestId("confirm-yes").click();
    await expect(ap.getByTestId("session-ended")).toContainText("closed");
    await expect(b.page.getByTestId("session-ended")).toContainText("closed", { timeout: 10_000 });
    await expect(c.page.getByTestId("session-ended")).toBeVisible({ timeout: 10_000 });

    // privacy: not one image upload from any participant, and nothing persisted in the browser
    expect(uploads).toEqual([]);
    expect(bobUploads).toEqual([]);
    const persisted = await ap.evaluate(async () => ({
      idb: "databases" in indexedDB ? (await indexedDB.databases()).length : 0,
      big: [...Object.entries(localStorage)].filter(([, v]) => v.length > 5000 || v.startsWith("data:image")).length,
    }));
    expect(persisted).toEqual({ idb: 0, big: 0 });

    await a.close(); await b.ctx.close(); await c.ctx.close();
  });

  test("a failed peer-to-peer transfer shows an error, keeps the slot unfilled, and can be retried", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    await createBooth(ap, "Flaky");
    const token = await boothToken(ap);

    const bctx = await userContext(browser, bob);
    await bctx.addInitScript(() => {
      const w = window as unknown as { RTCPeerConnection: typeof RTCPeerConnection; __noRtc?: boolean };
      const Orig = w.RTCPeerConnection;
      w.RTCPeerConnection = function (this: unknown, ...args: ConstructorParameters<typeof RTCPeerConnection>) {
        if (w.__noRtc) throw new Error("blocked for test");
        return new Orig(...args);
      } as unknown as typeof RTCPeerConnection;
      w.RTCPeerConnection.prototype = Orig.prototype;
    });
    const bp = await bctx.newPage();
    await bp.goto(`/join/${token}`);
    await bp.getByTestId("join-button").click();
    await bp.evaluate(() => { (window as unknown as { __noRtc: boolean }).__noRtc = true; });

    await bp.getByTestId("room-slot-1").click();
    await bp.getByTestId("room-upload").click();
    await bp.getByTestId("session-file-input").setInputFiles(png(1));
    await bp.getByTestId("prep-confirm").click();
    await expect(bp.getByTestId("send-error")).toBeVisible();
    await expect(bp.getByTestId("toast-error")).toBeVisible();
    await expect(bp.getByTestId("photo-prep")).toBeVisible(); // nothing was faked: still in the prep screen
    await expect(ap.getByTestId("progress-text")).toContainText("1 out of 4");
    await expect(ap.getByTestId("room-slot-1")).not.toHaveAttribute("data-state", "completed");

    // connectivity "returns": retry succeeds
    await bp.evaluate(() => { (window as unknown as { __noRtc: boolean }).__noRtc = false; });
    await bp.getByTestId("prep-confirm").click();
    await expect(bp.getByTestId("photo-prep")).toBeHidden({ timeout: 20_000 });
    await expect(ap.getByTestId("progress-text")).toContainText("2 out of 4", { timeout: 10_000 });
    await a.close(); await bctx.close();
  });

  test("a friend who joins sees the owner's photo, peer-to-peer, and sees it again after a reload", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    const uploads = watchUploads(ap);
    await createBooth(ap, "Show me");
    const token = await boothToken(ap);
    const b = await join(browser, bob, token);
    const bobUploads = watchUploads(b.page);
    await b.page.getByTestId("join-button").click();
    await expect(b.page.getByTestId("room-slot-0")).toHaveAttribute("data-photo", "shown", { timeout: 15_000 });
    await expect(b.page.getByTestId("room-slot-1")).not.toHaveAttribute("data-photo", "shown");

    await b.page.reload();
    await expect(b.page.getByTestId("room-slot-0")).toHaveAttribute("data-photo", "shown", { timeout: 15_000 });

    // fetching the owner's photo must not get in the way of sending one
    await takeSlot(b.page, 1);
    await expect(ap.getByTestId("progress-text")).toContainText("2 out of 4", { timeout: 10_000 });
    expect([...uploads, ...bobUploads]).toEqual([]);
    await a.close(); await b.ctx.close();
  });

  test("sending fails fast when the server says the host has no open connection", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    await createBooth(ap, "Nobody home");
    const token = await boothToken(ap);

    const bctx = await userContext(browser, bob);
    const bp = await bctx.newPage();
    await bp.routeWebSocket(/\/ws\?/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => {
        if (JSON.parse(String(m)).t === "signal") ws.send(JSON.stringify({ t: "signal-failed", to: "host" }));
        else server.send(m);
      });
    });
    await bp.goto(`/join/${token}`);
    await bp.getByTestId("join-button").click();
    await bp.getByTestId("room-slot-1").click();
    await bp.getByTestId("room-upload").click();
    await bp.getByTestId("session-file-input").setInputFiles(png(1));
    await bp.getByTestId("prep-confirm").click();
    await expect(bp.getByTestId("send-error")).toBeVisible({ timeout: 6_000 }); // well under the 15s connect timeout
    await a.close(); await bctx.close();
  });

  test("a connection that drops in the middle of sending ends in an error, not an endless spinner", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    await createBooth(ap, "Dropout");
    const token = await boothToken(ap);

    const bctx = await userContext(browser, bob);
    await bctx.addInitScript(() => {
      const w = window as unknown as { __stall?: boolean; __stalled?: boolean };
      const real = Object.getOwnPropertyDescriptor(RTCDataChannel.prototype, "bufferedAmount")!.get!;
      Object.defineProperty(RTCDataChannel.prototype, "bufferedAmount", {
        configurable: true,
        get() {
          if (!w.__stall) return real.call(this);
          w.__stalled = true;
          return 8 * 1024 * 1024; // send buffer full and never draining
        },
      });
    });
    const bp = await bctx.newPage();
    await bp.goto(`/join/${token}`);
    await bp.getByTestId("join-button").click();
    await bp.getByTestId("room-slot-1").click();
    await bp.getByTestId("room-upload").click();
    await bp.getByTestId("session-file-input").setInputFiles(png(1));
    await expect(bp.getByTestId("prep-confirm")).toBeEnabled();
    await bp.evaluate(() => { (window as unknown as { __stall: boolean }).__stall = true; });
    await bp.getByTestId("prep-confirm").click();
    await bp.waitForFunction(() => (window as unknown as { __stalled?: boolean }).__stalled);

    await a.close(); // host's device disappears mid-transfer
    await expect(bp.getByTestId("send-error")).toBeVisible({ timeout: 40_000 });
    await a.close(); await bctx.close();
  });

  test("reloading the owner's tab loses the in-memory photos honestly, and reopens those spots", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    ap.on("dialog", (d) => void d.accept()); // beforeunload prompt
    await createBooth(ap, "Reload me");
    const token = await boothToken(ap);
    const b = await join(browser, bob, token);
    await b.page.getByTestId("join-button").click();
    await takeSlot(b.page, 1);
    await expect(ap.getByTestId("progress-text")).toContainText("2 out of 4");

    await ap.reload();
    await expect(ap.getByTestId("photos-lost")).toContainText("2 photos were lost");
    await expect(ap.getByTestId("progress-text")).toContainText("0 out of 4");
    await expect(ap.getByTestId("room-slot-1")).toHaveAttribute("data-state", "empty");
    await expect(b.page.getByTestId("progress-text")).toContainText("0 out of 4", { timeout: 10_000 });
    await a.close(); await b.ctx.close();
  });

  test("when the owner leaves, the temporary session ends for everyone", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    await createBooth(ap, "Gone soon");
    const token = await boothToken(ap);
    const b = await join(browser, bob, token);
    await b.page.getByTestId("join-button").click();
    await expect(b.page.getByTestId("host-offline")).toBeHidden();

    await a.close(); // host closes the tab
    await expect(b.page.getByTestId("host-offline")).toBeVisible({ timeout: 10_000 });
    await expect(b.page.getByTestId("session-ended")).toContainText("host left", { timeout: 20_000 });
    await b.ctx.close();
  });

  test("prevents two people from taking the same slot (atomic reservation)", async ({ request }) => {
    const alice = newUser("Alice"), bob = newUser("Bob"), cara = newUser("Cara");
    const created = await request.post("/api/sessions", {
      headers: { authorization: devAuth(alice) },
      data: { title: "Race", themeId: "pink-pop", layout: { cols: 1, rows: 3, aspect: 4 / 3 }, allowEdits: true, expiresIn: "never" },
    });
    expect(created.status()).toBe(201);
    const { token } = await created.json();
    for (const u of [bob, cara]) expect((await request.post(`/api/sessions/${token}/join`, { headers: { authorization: devAuth(u) } })).status()).toBe(200);

    const results = await Promise.all([bob, cara].map((u) => request.post(`/api/sessions/${token}/slots/1/reserve`, { headers: { authorization: devAuth(u) } })));
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
    expect((await results.find((r) => r.status() === 409)!.json()).error.code).toBe("SLOT_TAKEN");

    const winner = results[0].status() === 200 ? bob : cara;
    const second = await request.post(`/api/sessions/${token}/slots/2/reserve`, { headers: { authorization: devAuth(winner) } });
    expect((await second.json()).error.code).toBe("SLOT_LIMIT");
  });

  test("slot completion is host-only metadata; there are no image endpoints at all", async ({ request }) => {
    const alice = newUser("Alice"), bob = newUser("Bob"), cara = newUser("Cara");
    const A = { authorization: devAuth(alice) }, B = { authorization: devAuth(bob) }, C = { authorization: devAuth(cara) };
    const { token } = await (await request.post("/api/sessions", { headers: A, data: { title: "Meta", themeId: "pink-pop", layout: { cols: 1, rows: 3, aspect: 4 / 3 }, allowEdits: true, expiresIn: "never" } })).json();
    for (const h of [B, C]) await request.post(`/api/sessions/${token}/join`, { headers: h });
    await request.post(`/api/sessions/${token}/slots/1/reserve`, { headers: B });
    const view = await (await request.get(`/api/sessions/${token}`, { headers: A })).json();
    const bobPid = view.slots[1].person.pid as string;
    const caraPid = view.people.find((p: { name: string }) => p.name === "Cara").pid as string;

    expect((await request.post(`/api/sessions/${token}/slots/1/complete`, { headers: B, data: { pid: bobPid } })).status()).toBe(403); // guests can't self-confirm
    expect((await request.post(`/api/sessions/${token}/slots/1/complete`, { headers: A, data: { pid: caraPid } })).status()).toBe(409); // not Cara's slot
    const ok = await request.post(`/api/sessions/${token}/slots/1/complete`, { headers: A, data: { pid: bobPid } });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).progress.done).toBe(1);

    // host reports it no longer holds the photo → the slot reopens
    const held = await request.post(`/api/sessions/${token}/held`, { headers: A, data: { held: [] } });
    expect((await held.json()).lost).toBe(1);
    expect((await request.post(`/api/sessions/${token}/held`, { headers: B, data: { held: [] } })).status()).toBe(403);

    for (const [method, url] of [["put", `/api/sessions/${token}/slots/1/photo`], ["get", "/api/photos/abc"], ["get", "/api/creations"], ["post", "/api/creations"]] as const) {
      const r = await request[method](url, { headers: A, data: method === "get" ? undefined : Buffer.from("x") });
      expect([404, 405]).toContain(r.status());
    }
    const json = JSON.stringify(await (await request.get(`/api/sessions/${token}`, { headers: A })).json());
    expect(json).not.toMatch(/photoUrl":"[^"]*(photos|data:)/);
  });

  test("shows a friendly message for an invalid invitation link", async ({ page }) => {
    await page.goto("/join/this-token-does-not-exist-123");
    await expect(page.getByTestId("room-error")).toContainText("isn't valid");
    await page.getByRole("button", { name: "Back to Flushii" }).click();
    await expect(page.getByTestId("home")).toBeVisible();
  });

  test("creator can remove a participant (with confirmation); removed people cannot rejoin", async ({ browser }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const a = await userContext(browser, alice);
    const ap = await a.newPage();
    await createBooth(ap, "Moderation");
    const token = await boothToken(ap);
    const b = await join(browser, bob, token);
    await b.page.getByTestId("join-button").click();
    await takeSlot(b.page, 1);
    await expect(ap.getByTestId("progress-text")).toContainText("2 out of 4");

    await ap.getByTestId("remove-participant").click();
    await expect(ap.getByTestId("confirm-dialog")).toContainText("Remove Bob");
    await ap.getByTestId("confirm-yes").click();
    await expect(ap.getByTestId("participant")).toHaveCount(1);
    await expect(ap.getByTestId("progress-text")).toContainText("1 out of 4");
    await b.page.reload();
    await b.page.getByTestId("join-button").click();
    await expect(b.page.getByTestId("toast-error")).toContainText("removed");
    await a.close(); await b.ctx.close();
  });

  test("closed booths reject changes; only the host can close", async ({ request }) => {
    const alice = newUser("Alice"), bob = newUser("Bob");
    const h = { authorization: devAuth(alice) };
    const { token } = await (await request.post("/api/sessions", { headers: h, data: { title: "Closing", themeId: "pink-pop", layout: { cols: 1, rows: 2, aspect: 4 / 3 }, allowEdits: false, expiresIn: "1h" } })).json();
    await request.post(`/api/sessions/${token}/join`, { headers: { authorization: devAuth(bob) } });
    expect((await request.post(`/api/sessions/${token}/close`, { headers: { authorization: devAuth(bob) } })).status()).toBe(403);
    expect((await request.post(`/api/sessions/${token}/close`, { headers: h })).status()).toBe(200);
    const r = await request.post(`/api/sessions/${token}/slots/1/reserve`, { headers: { authorization: devAuth(bob) } });
    expect(r.status()).toBe(409);
    expect((await r.json()).error.code).toBe("SESSION_CLOSED");
  });

  test("group home lists booths I host or joined", async ({ page }) => {
    await page.addInitScript((u) => sessionStorage.setItem("flushii.mockUserJson", JSON.stringify(u)), newUser("Lister"));
    await page.goto("/group");
    await expect(page.getByText("No shared booths yet")).toBeVisible();
    await page.getByTestId("new-group-booth").click();
    await expect(page.getByTestId("step-template")).toBeVisible();
  });
});

test.describe("Telegram initData validation (API)", () => {
  const user = { id: 424242, first_name: "Tele", username: "tele" };

  test("accepts correctly signed data", async ({ request }) => {
    const res = await request.get("/api/me", { headers: { authorization: `tma ${signInitData(user, BOT_TOKEN)}` } });
    expect(res.status()).toBe(200);
    expect((await res.json()).user.firstName).toBe("Tele");
  });

  test("rejects tampered data", async ({ request }) => {
    const bad = signInitData(user, BOT_TOKEN).replace(encodeURIComponent("Tele"), encodeURIComponent("Evil"));
    const res = await request.get("/api/me", { headers: { authorization: `tma ${bad}` } });
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("INIT_DATA_INVALID");
  });

  test("rejects data signed with another bot token", async ({ request }) => {
    expect((await request.get("/api/me", { headers: { authorization: `tma ${signInitData(user, "999:OTHER")}` } })).status()).toBe(401);
  });

  test("rejects expired data with a distinct code", async ({ request }) => {
    const old = signInitData(user, BOT_TOKEN, Math.floor(Date.now() / 1000) - 3 * 24 * 3600);
    const res = await request.get("/api/me", { headers: { authorization: `tma ${old}` } });
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("INIT_DATA_EXPIRED");
  });

  test("requires authentication for private endpoints", async ({ request }) => {
    expect((await request.get("/api/me")).status()).toBe(401);
    expect((await request.get("/api/sessions")).status()).toBe(401);
  });

  test("shows a banner when the session expires", async ({ page }) => {
    await page.route("**/api/me", (r) => r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "INIT_DATA_EXPIRED", message: "expired" } }) }));
    await page.goto("/");
    await expect(page.getByTestId("auth-error")).toContainText("expired");
  });
});

test.describe("profile & settings", () => {
  test("persists preferences and deletes data after confirmation", async ({ page }) => {
    await page.addInitScript((u) => sessionStorage.setItem("flushii.mockUserJson", JSON.stringify(u)), newUser("Prefs"));
    await page.goto("/profile");
    await page.getByRole("switch", { name: /Mirror selfies/ }).click();
    await page.getByRole("radio", { name: "JPEG" }).click();
    await page.getByRole("switch", { name: /Show my name/ }).click();
    await page.reload();
    await expect(page.getByRole("switch", { name: /Mirror selfies/ })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByRole("radio", { name: "JPEG" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("switch", { name: /Show my name/ })).toHaveAttribute("aria-checked", "false");
    await page.getByTestId("delete-data").click();
    await expect(page.getByTestId("confirm-dialog")).toBeVisible();
    await page.getByTestId("confirm-yes").click();
    await expect(page.getByTestId("toast-success")).toContainText("deleted");
  });
});
