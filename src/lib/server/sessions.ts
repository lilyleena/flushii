import { createHmac, randomBytes } from "node:crypto";
import { ApiError, E } from "./errors";
import { Db, db, type SessionRecord, type UserRecord } from "./db";
import { emitSession } from "./events";
import { isHostOnline } from "./presence";
import type {
  CreateSessionInput,
  MeDTO,
  PersonDTO,
  SessionDTO,
  SessionListItem,
  SessionStatus,
  SlotDTO,
} from "@/lib/types";

/**
 * Session logic. The server stores ONLY metadata: who holds which slot and its state.
 * Photo bytes never reach this process; they go host ↔ participant over WebRTC.
 */

export const RESERVATION_TTL_MS = 3 * 60 * 1000;
const MAX_PARTICIPANTS = 30;

const g = globalThis as unknown as { __flushiiSecret?: string };
const secret = () =>
  (g.__flushiiSecret ??= process.env.SESSION_SECRET ?? process.env.TELEGRAM_BOT_TOKEN ?? randomBytes(24).toString("hex"));

/** Opaque, per-session public id for a person – internal user ids never leave the server. */
export const pidFor = (token: string, userId: number) =>
  createHmac("sha256", secret()).update(`${token}:${userId}`).digest("base64url").slice(0, 12);

const EXPIRY_MS = { "1h": 3600e3, "24h": 86400e3, "7d": 7 * 86400e3 } as const;

export function createSession(user: UserRecord, input: CreateSessionInput): SessionRecord {
  const total = input.layout.cols * input.layout.rows;
  const now = new Date();
  const rec: SessionRecord = {
    token: Db.newToken(16),
    creatorId: user.id,
    title: input.title,
    description: input.description ?? "",
    themeId: input.themeId,
    layout: input.layout,
    allowEdits: input.allowEdits,
    expiresAt: input.expiresIn === "never" ? null : new Date(now.getTime() + EXPIRY_MS[input.expiresIn]).toISOString(),
    closedAt: null,
    endedReason: null,
    createdAt: now.toISOString(),
    completedAt: null,
    slots: Array.from({ length: total }, (_, index) => ({ index, state: "empty", userId: null, reservedAt: null, completedAt: null })),
    participants: [{ userId: user.id, role: "creator", joinedAt: now.toISOString() }],
    removedUserIds: [],
  };
  db().sessions.set(rec.token, rec);
  db().save();
  return rec;
}

export function getSession(token: string): SessionRecord {
  const rec = /^[A-Za-z0-9_-]{16,64}$/.test(token) ? db().sessions.get(token) : undefined;
  if (!rec) throw E.notFound("This invitation link isn't valid. It may have been mistyped or already ended.");
  sweep(rec);
  return rec;
}

export function statusOf(rec: SessionRecord): SessionStatus {
  if (rec.closedAt) return "closed";
  if (rec.expiresAt && Date.now() > new Date(rec.expiresAt).getTime()) return "expired";
  if (rec.completedAt) return "complete";
  return "open";
}

function sweep(rec: SessionRecord) {
  const now = Date.now();
  let changed = false;
  for (const s of rec.slots)
    if (s.state === "reserved" && s.reservedAt && now - s.reservedAt > RESERVATION_TTL_MS) {
      s.state = "empty"; s.userId = null; s.reservedAt = null; changed = true;
    }
  if (changed) db().save();
}

const clearSlot = (s: SessionRecord["slots"][number]) => { s.state = "empty"; s.userId = null; s.reservedAt = null; s.completedAt = null; };

function personName(u: UserRecord | undefined, isCreator: boolean, isMe: boolean): string {
  if (!u) return "Friend";
  if (isMe || isCreator || u.prefs.showNameInGroups) return u.firstName;
  return "A friend";
}
function personPhoto(u: UserRecord | undefined, isCreator: boolean, isMe: boolean): string | null {
  if (!u) return null;
  return isMe || isCreator || u.prefs.showAvatarInGroups ? (u.photoUrl ?? null) : null;
}

export function viewSession(rec: SessionRecord, viewer: UserRecord | null): SessionDTO {
  sweep(rec);
  const d = db();
  const status = statusOf(rec);
  const isParticipant = (id: number) => rec.participants.some((p) => p.userId === id);
  const people: PersonDTO[] = rec.participants.map((p) => {
    const u = d.users.get(p.userId);
    const isMe = viewer?.id === p.userId;
    return {
      pid: pidFor(rec.token, p.userId),
      name: personName(u, p.role === "creator", isMe),
      photoUrl: personPhoto(u, p.role === "creator", isMe),
      role: p.role,
      isMe,
    };
  });
  const byUser = new Map(rec.participants.map((p) => [p.userId, p]));
  const now = Date.now();
  const slots: SlotDTO[] = rec.slots.map((s) => {
    const owner = s.userId !== null ? d.users.get(s.userId) : undefined;
    const part = s.userId !== null ? byUser.get(s.userId) : undefined;
    const isMe = viewer !== null && s.userId === viewer.id;
    return {
      index: s.index,
      state: s.state,
      person:
        s.userId !== null
          ? {
              pid: pidFor(rec.token, s.userId),
              name: personName(owner, part?.role === "creator", isMe),
              photoUrl: personPhoto(owner, part?.role === "creator", isMe),
            }
          : null,
      mine: isMe,
      rev: s.state === "completed" ? s.completedAt : null,
      reservedForSec:
        s.state === "reserved" && s.reservedAt ? Math.max(0, Math.round((RESERVATION_TTL_MS - (now - s.reservedAt)) / 1000)) : null,
    };
  });
  const creator = d.users.get(rec.creatorId);
  const role: SessionDTO["viewer"]["role"] = !viewer ? "visitor" : viewer.id === rec.creatorId ? "creator" : isParticipant(viewer.id) ? "participant" : "visitor";
  return {
    token: rec.token,
    title: rec.title,
    description: rec.description,
    themeId: rec.themeId,
    layout: rec.layout,
    status,
    endReason: rec.endedReason,
    hostOnline: isHostOnline(rec.token),
    allowEdits: rec.allowEdits,
    expiresAt: rec.expiresAt,
    createdAt: rec.createdAt,
    completedAt: rec.completedAt,
    creator: { name: creator?.firstName ?? "Someone", photoUrl: creator?.photoUrl ?? null },
    slots,
    people,
    progress: { done: rec.slots.filter((s) => s.state === "completed").length, total: rec.slots.length },
    viewer: { role, pid: viewer && role !== "visitor" ? pidFor(rec.token, viewer.id) : null },
  };
}

function assertOpen(rec: SessionRecord, { allowComplete = false } = {}) {
  const st = statusOf(rec);
  if (st === "closed")
    throw new ApiError(409, "SESSION_CLOSED", rec.endedReason === "owner-left" ? "The host left, so this booth ended." : "The host ended this booth.");
  if (st === "expired") throw new ApiError(410, "SESSION_EXPIRED", "This booth has expired.");
  if (st === "complete" && !allowComplete) throw new ApiError(409, "SESSION_CLOSED", "Every slot is already filled. Nice teamwork!");
}

export function joinSession(rec: SessionRecord, user: UserRecord) {
  if (rec.removedUserIds.includes(user.id)) throw new ApiError(403, "REMOVED", "You were removed from this booth.");
  assertOpen(rec, { allowComplete: true });
  if (rec.participants.some((p) => p.userId === user.id)) return;
  if (statusOf(rec) === "complete") throw new ApiError(409, "SESSION_FULL", "Every slot is already filled.");
  if (rec.participants.length >= MAX_PARTICIPANTS) throw new ApiError(409, "SESSION_FULL", "This booth is full.");
  rec.participants.push({ userId: user.id, role: "guest", joinedAt: new Date().toISOString() });
  db().save();
  emitSession(rec.token, "joined");
}

function slotAt(rec: SessionRecord, index: number) {
  const s = rec.slots[index];
  if (!s) throw E.validation("That slot doesn't exist.");
  return s;
}

function requireParticipant(rec: SessionRecord, user: UserRecord) {
  if (rec.removedUserIds.includes(user.id)) throw new ApiError(403, "REMOVED", "You were removed from this booth.");
  if (!rec.participants.some((p) => p.userId === user.id)) throw new ApiError(403, "NOT_JOINED", "Join the booth first.");
}

/**
 * Atomic slot reservation: check-then-set runs synchronously in one tick, so concurrent requests can't both win.
 * SQL equivalent: UPDATE slots SET state='reserved', user_id=$u WHERE session=$s AND idx=$i AND state='empty' → 1 row or 409.
 */
export function reserveSlot(rec: SessionRecord, user: UserRecord, index: number) {
  assertOpen(rec, { allowComplete: true });
  requireParticipant(rec, user);
  const slot = slotAt(rec, index);
  const isCreator = rec.creatorId === user.id;
  if (slot.state !== "empty" && slot.userId !== user.id)
    throw new ApiError(409, "SLOT_TAKEN", slot.state === "reserved" ? "Someone else just picked that spot." : "That spot is already taken.");
  if (!isCreator) {
    const other = rec.slots.find((s) => s.userId === user.id && s.index !== index);
    if (other) throw new ApiError(409, "SLOT_LIMIT", "You already have a spot in this strip.");
  }
  if (slot.state === "completed") {
    if (!rec.allowEdits && !isCreator) throw E.forbidden("The host turned off photo changes for this booth.");
    return;
  }
  if (statusOf(rec) === "complete") throw new ApiError(409, "SESSION_CLOSED", "Every slot is already filled.");
  slot.state = "reserved";
  slot.userId = user.id;
  slot.reservedAt = Date.now();
  db().save();
  emitSession(rec.token, "reserved");
}

export function releaseSlot(rec: SessionRecord, user: UserRecord, index: number) {
  const slot = slotAt(rec, index);
  if (slot.state === "reserved" && slot.userId === user.id) {
    clearSlot(slot);
    db().save();
    emitSession(rec.token, "released");
  }
}

function recomputeCompletion(rec: SessionRecord) {
  if (rec.slots.every((s) => s.state === "completed")) rec.completedAt ??= new Date().toISOString();
  else rec.completedAt = null;
}

/**
 * HOST ONLY. The host's browser calls this after it has actually received (and decoded) a photo in memory.
 * Without `pid` the host marks its own slot. The server records state only – never the image.
 */
export function completeSlot(rec: SessionRecord, host: UserRecord, index: number, pid?: string) {
  if (rec.creatorId !== host.id) throw E.forbidden("Only the host can confirm photos.");
  assertOpen(rec, { allowComplete: true });
  const slot = slotAt(rec, index);
  let ownerId = host.id;
  if (pid) {
    const target = rec.participants.find((p) => pidFor(rec.token, p.userId) === pid);
    if (!target) throw E.notFound("That person isn't in this booth anymore.");
    ownerId = target.userId;
    const holds = slot.userId === ownerId && (slot.state === "reserved" || (slot.state === "completed" && (rec.allowEdits || ownerId === host.id)));
    if (!holds) throw new ApiError(409, "SLOT_TAKEN", "That spot isn't reserved by this person.");
  } else if (slot.state !== "empty" && slot.userId !== host.id) {
    throw new ApiError(409, "SLOT_TAKEN", "That spot belongs to someone else.");
  }
  const wasComplete = !!rec.completedAt;
  slot.state = "completed";
  slot.userId = ownerId;
  slot.reservedAt = null;
  slot.completedAt = new Date().toISOString();
  recomputeCompletion(rec);
  db().save();
  emitSession(rec.token, "completed-slot");
  if (!wasComplete && rec.completedAt) emitSession(rec.token, "completed");
}

/**
 * HOST ONLY. The host reports which slots it still holds in memory. Anything marked completed that the
 * host no longer has (page reload, tab crash) is reset to empty, so the strip never claims photos that are gone.
 */
export function reconcileHeld(rec: SessionRecord, host: UserRecord, held: number[]): number {
  if (rec.creatorId !== host.id) throw E.forbidden("Only the host can do that.");
  if (statusOf(rec) === "closed") return 0;
  let lost = 0;
  for (const s of rec.slots)
    if (s.state === "completed" && !held.includes(s.index)) { clearSlot(s); lost++; }
  if (lost) {
    rec.completedAt = null;
    db().save();
    emitSession(rec.token, "released");
  }
  return lost;
}

export function removeParticipant(rec: SessionRecord, user: UserRecord, pid: string) {
  if (rec.creatorId !== user.id) throw E.forbidden("Only the host can remove people.");
  assertOpen(rec, { allowComplete: true });
  const target = rec.participants.find((p) => pidFor(rec.token, p.userId) === pid);
  if (!target) throw E.notFound("That person already left.");
  if (target.role === "creator") throw E.forbidden("You can't remove yourself from your own booth.");
  for (const s of rec.slots) if (s.userId === target.userId) clearSlot(s);
  rec.participants = rec.participants.filter((p) => p.userId !== target.userId);
  rec.removedUserIds.push(target.userId);
  rec.completedAt = null;
  db().save();
  emitSession(rec.token, "removed");
}

export function endSession(rec: SessionRecord, reason: "closed" | "owner-left") {
  if (rec.closedAt) return;
  rec.closedAt = new Date().toISOString();
  rec.endedReason = reason;
  for (const s of rec.slots) if (s.state === "reserved") clearSlot(s);
  db().save();
  emitSession(rec.token, "closed");
}

export function closeSession(rec: SessionRecord, user: UserRecord) {
  if (rec.creatorId !== user.id) throw E.forbidden("Only the host can close this booth.");
  endSession(rec, "closed");
}

export function listSessionsFor(user: UserRecord): SessionListItem[] {
  const out: SessionListItem[] = [];
  for (const rec of db().sessions.values()) {
    const me = rec.participants.find((p) => p.userId === user.id);
    if (!me) continue;
    sweep(rec);
    out.push({
      token: rec.token,
      title: rec.title,
      status: statusOf(rec),
      progress: { done: rec.slots.filter((s) => s.state === "completed").length, total: rec.slots.length },
      role: me.role === "creator" ? "creator" : "participant",
      createdAt: rec.createdAt,
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function meDTO(user: UserRecord): MeDTO {
  return {
    user: { id: user.id, firstName: user.firstName, lastName: user.lastName, username: user.username, photoUrl: user.photoUrl },
    stats: { groupSessions: [...db().sessions.values()].filter((s) => s.participants.some((p) => p.userId === user.id)).length },
    prefs: user.prefs,
  };
}

export function deleteUserData(user: UserRecord) {
  const d = db();
  for (const rec of [...d.sessions.values()]) {
    if (rec.creatorId === user.id) {
      endSession(rec, "closed");
      d.sessions.delete(rec.token);
    } else if (rec.participants.some((p) => p.userId === user.id)) {
      for (const s of rec.slots) if (s.userId === user.id) clearSlot(s);
      rec.participants = rec.participants.filter((p) => p.userId !== user.id);
      rec.completedAt = null;
      emitSession(rec.token, "removed");
    }
  }
  d.users.delete(user.id);
  d.save();
}
