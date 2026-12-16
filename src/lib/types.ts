/** API data-transfer types shared by the Next.js route handlers and the browser client. */
import type { FilterId, LayoutSpec } from "@/features/editor/model/types";

export interface Preferences {
  defaultFilter: FilterId;
  defaultTimer: 0 | 3 | 5 | 10;
  mirrorFront: boolean;
  defaultCaption: string;
  showDate: boolean;
  haptics: boolean;
  exportType: "png" | "jpeg";
  /** privacy: show my name / avatar to other people in shared booths */
  showNameInGroups: boolean;
  showAvatarInGroups: boolean;
}

export const DEFAULT_PREFS: Preferences = {
  defaultFilter: "original",
  defaultTimer: 3,
  mirrorFront: true,
  defaultCaption: "Flushii",
  showDate: true,
  haptics: true,
  exportType: "png",
  showNameInGroups: true,
  showAvatarInGroups: true,
};

export interface MeDTO {
  user: { id: number; firstName: string; lastName?: string; username?: string; photoUrl?: string };
  stats: { groupSessions: number };
  prefs: Preferences;
}

export type SlotState = "empty" | "reserved" | "completed";
export type SessionStatus = "open" | "complete" | "closed" | "expired";
export type EndReason = "closed" | "owner-left";

export interface PersonDTO {
  /** opaque per-session id (never the internal user id) */
  pid: string;
  name: string;
  photoUrl: string | null;
  role: "creator" | "guest";
  isMe: boolean;
}

export interface SlotDTO {
  index: number;
  state: SlotState;
  person: Pick<PersonDTO, "pid" | "name" | "photoUrl"> | null;
  mine: boolean;
  /** changes whenever the slot gets a new photo (completed only) */
  rev: string | null;
  /** seconds until a reservation lapses (reserved only) */
  reservedForSec: number | null;
}

export interface SessionDTO {
  token: string;
  title: string;
  description: string;
  themeId: string;
  layout: LayoutSpec;
  status: SessionStatus;
  endReason: EndReason | null;
  /** is the host's browser connected (it holds the photos and receives new ones) */
  hostOnline: boolean;
  allowEdits: boolean;
  expiresAt: string | null;
  createdAt: string;
  completedAt: string | null;
  creator: { name: string; photoUrl: string | null };
  slots: SlotDTO[];
  people: PersonDTO[];
  progress: { done: number; total: number };
  viewer: { role: "creator" | "participant" | "visitor"; pid: string | null };
}

export interface CreateSessionInput {
  title: string;
  description?: string;
  themeId: string;
  layout: LayoutSpec;
  allowEdits: boolean;
  expiresIn: "never" | "1h" | "24h" | "7d";
}

export interface SessionListItem {
  token: string;
  title: string;
  status: SessionStatus;
  progress: { done: number; total: number };
  role: "creator" | "participant";
  createdAt: string;
}

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "INIT_DATA_INVALID"
  | "INIT_DATA_EXPIRED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "VALIDATION"
  | "SLOT_TAKEN"
  | "SLOT_LIMIT"
  | "SESSION_CLOSED"
  | "SESSION_EXPIRED"
  | "SESSION_FULL"
  | "REMOVED"
  | "NOT_JOINED"
  | "INTERNAL";
