# Flushii

A privacy-first social photobooth Telegram Mini App. Snap or upload photos, style photo strips (filters, pixel
stickers, text, frames), invite friends to fill slots in real time, then download or share the result.

**Photos belong to you.** Flushii processes them in your browser (Canvas, File API, MediaDevices) and never
stores them: no image hosting, no database blobs, nothing in localStorage/IndexedDB.

## Run
```bash
pnpm install
pnpm dev            # http://localhost:3000 (custom server: Next.js + WebSocket)
pnpm exec playwright install chromium
pnpm test:e2e       # builds, starts on :3100, runs the E2E suite
```
Outside Telegram a mock identity is used (`?mockUser=bob`, or the “mock” dropdown). For real Telegram: set
`TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TG_BOT_USERNAME`, serve over HTTPS and set the Mini App URL in BotFather.
See [docs/BACKEND.md](docs/BACKEND.md) for the architecture and env vars.

## How group booths work
1. The host creates a booth; the server stores only metadata (title, layout, slot states) and returns an invite link.
2. Friends open the link, join, reserve a slot (atomically) and pick a photo.
3. The photo goes **directly to the host's browser** over a WebRTC DataChannel (the server relays only signalling).
4. The host's tab holds every photo in memory, composes the strip and exports it. Ending the session discards all of it.

## Limits (by design)
- The host must keep the tab open. Reloading or closing it loses unsaved photos; the app says so and reopens those slots.
- If the host disconnects for longer than the grace period the session ends.
- Without a TURN server some networks can't connect peer-to-peer; the sender sees a clear error and can retry. There is no storage fallback.
- The gallery is per tab: refreshing clears it. Download what you want to keep.
- Instagram/TikTok/Facebook can't be posted to directly; Flushii exports the right size and uses the device share sheet or download.
