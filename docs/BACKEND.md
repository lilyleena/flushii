# Flushii backend

**Core rule: the server never sees, stores or relays a photo.** Photos exist only in browser memory
(Blobs / object URLs). The backend coordinates *who* is in a session and *which slots are taken*; image
bytes travel host ⇄ participant over a WebRTC DataChannel.

```
 Guest browser ──(REST: join / reserve)──────────▶ Flushii server ◀── metadata only: users, sessions, slots
      │  ▲                                              │  ▲
      │  └──── WebSocket /ws: live state + SDP/ICE ─────┘  │
      │                                                    │
      └════════ WebRTC DataChannel (photo bytes) ═════▶ Host browser (holds every photo in memory)
                                                         └─ REST: "complete slot N" (after it truly received it)
```

The same channel type works in the other direction for the host's own photos: a joined participant opens a
connection, sends `{type:"get"}`, and the host's browser streams back the photos in the host's own slots
(never other participants'). `SlotDTO.rev` changes when a slot gets a new photo, so participants know to refetch.

## Runtime
`server.ts` is a small custom Node server (Next.js + `ws`), because route handlers can't hold WebSockets.
`pnpm dev` / `pnpm start` both run it. State is in-process (`src/lib/server/db.ts`), snapshotted as JSON
metadata to `.data/db.json` in dev (`FLUSHII_MEMORY_ONLY=1` disables). No image is ever written there.

## Auth
`Authorization: tma <initData>` is validated server-side (HMAC-SHA256 with `TELEGRAM_BOT_TOKEN`, `auth_date`
max age `INIT_DATA_MAX_AGE_SEC`, default 24 h): `INIT_DATA_INVALID` / `INIT_DATA_EXPIRED`.
`Authorization: dev <base64url JSON>` works only with `ALLOW_DEV_AUTH=1` or outside production.
The WebSocket authenticates with the same header in its first `auth` message.

## REST (metadata only)
| Method & path | Notes |
|---|---|
| `GET/PATCH/DELETE /api/me` | profile, preferences; DELETE erases the user's sessions/memberships |
| `GET/POST /api/sessions` | my booths / create (token = 128-bit random) |
| `GET /api/sessions/:token` | invitation view (auth optional) |
| `POST /api/sessions/:token/join` | |
| `POST/DELETE /api/sessions/:token/slots/:i/reserve` | atomic reserve / release (3 min TTL), one slot per guest |
| `POST /api/sessions/:token/slots/:i/complete` | **host only**: "I now hold this photo" (body `{pid}`); no image |
| `POST /api/sessions/:token/held` | **host only**: lists slots still in memory; others reset to EMPTY |
| `DELETE /api/sessions/:token/participants/:pid` | host only; removed users can't rejoin |
| `POST /api/sessions/:token/close` | host only: ends the temporary session |

There are deliberately **no** photo, upload or gallery endpoints.

## WebSocket `/ws?token=…`
Client → server: `auth`, `hello {host}`, `signal {to, data}`. Server → client: `state` (personalised session
view, pushed on every change), `signal {from, data}`, `signal-failed`.
- Signalling payloads are SDP/ICE only (≤ 32 KB); the server relays host ⇄ guest and nothing else.
- Host presence is tracked. If the host's last socket drops, a grace period (`HOST_GRACE_MS`, default 120 s) starts;
  when it ends the session is closed with reason `owner-left`.

## Slots
`EMPTY → RESERVED → COMPLETED`. Reservation is a synchronous check-and-set (SQL equivalent:
`UPDATE slots SET state='reserved', user_id=$u WHERE session=$s AND idx=$i AND state='empty'` → 1 row or `409 SLOT_TAKEN`).
`COMPLETED` is only set by the host after its browser received and decoded the photo.

## Environment
| Var | Purpose |
|---|---|
| `TELEGRAM_BOT_TOKEN` | required in production (initData validation) |
| `SESSION_SECRET` | HMAC key for opaque per-session person ids |
| `INIT_DATA_MAX_AGE_SEC` | initData freshness (default 86400) |
| `ALLOW_DEV_AUTH`, `NEXT_PUBLIC_ENABLE_MOCK` | dev/mock identity outside `next dev` |
| `HOST_GRACE_MS` | how long a session survives a host disconnect |
| `NEXT_PUBLIC_ICE_SERVERS` | JSON `RTCIceServer[]` (default: Google STUN). **Add a TURN server for production** |
| `NEXT_PUBLIC_TG_BOT_USERNAME`, `NEXT_PUBLIC_TG_APP_NAME` | build `t.me/<bot>/<app>?startapp=join_<token>` |
| `DATA_DIR`, `FLUSHII_MEMORY_ONLY` | dev metadata snapshot location / disable |

## Production notes
- Metadata → Postgres (`users`, `sessions`, `participants`, `slots`); still no image columns.
- Multiple instances: replace the in-process bus/presence with Redis pub/sub, or pin a session to one instance.
- WebRTC across strict NATs needs TURN. TURN relays encrypted bytes but still never stores them.
- Rate-limit `/ws` and REST; add scheduled cleanup of expired sessions.
