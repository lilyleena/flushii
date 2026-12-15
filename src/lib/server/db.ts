import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { LayoutSpec } from "@/features/editor/model/types";
import { DEFAULT_PREFS, type Preferences, type SlotState } from "@/lib/types";

/**
 * Storage boundary for METADATA ONLY (users, preferences, session + slot state).
 * Photos are never stored here: they live in the host's browser memory and travel peer-to-peer.
 * The dev adapter is in-memory with a JSON snapshot; swap for Postgres in production (docs/BACKEND.md).
 */

export interface UserRecord {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string; // Telegram avatar URL (served by Telegram, not us)
  createdAt: string;
  prefs: Preferences;
}

export interface SlotRecord {
  index: number;
  state: SlotState;
  userId: number | null;
  reservedAt: number | null;
  completedAt: string | null;
}

export interface ParticipantRecord {
  userId: number;
  role: "creator" | "guest";
  joinedAt: string;
}

export type EndReason = "closed" | "owner-left";

export interface SessionRecord {
  token: string;
  creatorId: number;
  title: string;
  description: string;
  themeId: string;
  layout: LayoutSpec;
  allowEdits: boolean;
  expiresAt: string | null;
  closedAt: string | null;
  endedReason: EndReason | null;
  createdAt: string;
  completedAt: string | null;
  slots: SlotRecord[];
  participants: ParticipantRecord[];
  removedUserIds: number[];
}

interface Snapshot {
  users: UserRecord[];
  sessions: SessionRecord[];
}

export class Db {
  users = new Map<number, UserRecord>();
  sessions = new Map<string, SessionRecord>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private dir: string, private persist: boolean) {
    if (persist) this.load();
  }

  static newToken(bytes = 16) {
    return randomBytes(bytes).toString("base64url");
  }

  upsertUser(u: Pick<UserRecord, "id" | "firstName" | "lastName" | "username" | "photoUrl">): UserRecord {
    const existing = this.users.get(u.id);
    if (existing) {
      Object.assign(existing, u);
      return existing;
    }
    const rec: UserRecord = { ...u, createdAt: new Date().toISOString(), prefs: { ...DEFAULT_PREFS } };
    this.users.set(u.id, rec);
    this.save();
    return rec;
  }

  save() {
    if (!this.persist || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try { this.flush(); } catch { /* best effort in dev store */ }
    }, 150);
  }

  flush() {
    fs.mkdirSync(this.dir, { recursive: true });
    const snap: Snapshot = { users: [...this.users.values()], sessions: [...this.sessions.values()] };
    const file = path.join(this.dir, "db.json");
    fs.writeFileSync(file + ".tmp", JSON.stringify(snap));
    fs.renameSync(file + ".tmp", file);
  }

  private load() {
    try {
      const snap = JSON.parse(fs.readFileSync(path.join(this.dir, "db.json"), "utf8")) as Snapshot;
      snap.users.forEach((u) => this.users.set(u.id, { ...u, prefs: { ...DEFAULT_PREFS, ...u.prefs } }));
      snap.sessions.forEach((s) => this.sessions.set(s.token, { ...s, endedReason: s.endedReason ?? null }));
    } catch { /* first run */ }
  }
}

const g = globalThis as unknown as { __flushiiDb?: Db };
export function db(): Db {
  if (!g.__flushiiDb) {
    const dir = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
    g.__flushiiDb = new Db(dir, process.env.FLUSHII_MEMORY_ONLY !== "1");
  }
  return g.__flushiiDb;
}
