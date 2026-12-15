import type { NextRequest } from "next/server";
import { ApiError, E } from "./errors";
import { db, type UserRecord } from "./db";
import { validateInitData } from "./telegram-auth";

/**
 * Resolves the caller from the Authorization header:
 *   `tma <initData>`  – real Telegram Mini App data, HMAC-validated with TELEGRAM_BOT_TOKEN
 *   `dev <base64url>` – development mock identity, only when ALLOW_DEV_AUTH=1 or NODE_ENV != production
 */
export function devAuthAllowed() {
  return process.env.ALLOW_DEV_AUTH === "1" || process.env.NODE_ENV !== "production";
}

export function optionalUser(req: NextRequest | Request): UserRecord | null {
  return userFromAuthHeader(req.headers.get("authorization"));
}

export function userFromAuthHeader(h: string | null | undefined): UserRecord | null {
  if (!h) return null;
  const sp = h.indexOf(" ");
  const scheme = h.slice(0, sp).toLowerCase();
  const value = h.slice(sp + 1).trim();

  if (scheme === "tma") {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new ApiError(500, "INTERNAL", "Server is missing TELEGRAM_BOT_TOKEN.");
    const maxAge = process.env.INIT_DATA_MAX_AGE_SEC ? Number(process.env.INIT_DATA_MAX_AGE_SEC) : undefined;
    const v = validateInitData(value, token, { maxAgeSec: maxAge });
    return db().upsertUser({
      id: v.user.id,
      firstName: v.user.first_name,
      lastName: v.user.last_name,
      username: v.user.username,
      photoUrl: v.user.photo_url,
    });
  }
  if (scheme === "dev") {
    if (!devAuthAllowed()) throw E.unauthorized("Development login is disabled.");
    try {
      const u = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
      if (typeof u.id !== "number" || typeof u.first_name !== "string") throw new Error("bad");
      return db().upsertUser({ id: u.id, firstName: u.first_name, lastName: u.last_name, username: u.username, photoUrl: u.photo_url });
    } catch {
      throw new ApiError(401, "INIT_DATA_INVALID", "Invalid development identity.");
    }
  }
  throw new ApiError(401, "UNAUTHORIZED", "Unsupported authorization scheme.");
}

export function requireUser(req: NextRequest | Request): UserRecord {
  const u = optionalUser(req);
  if (!u) throw E.unauthorized();
  return u;
}
