import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "./errors";

export interface ValidatedInitData {
  user: { id: number; first_name: string; last_name?: string; username?: string; photo_url?: string; language_code?: string };
  authDate: number;
  startParam?: string;
}

/**
 * Validates Telegram Mini App `initData` as documented by Telegram:
 * secret = HMAC_SHA256(key="WebAppData", botToken); hash = HMAC_SHA256(secret, data_check_string).
 * Never trust `initDataUnsafe` from the client – only data that passes this check.
 */
export function validateInitData(
  initData: string,
  botToken: string,
  opts: { maxAgeSec?: number; now?: number } = {},
): ValidatedInitData {
  const maxAge = opts.maxAgeSec ?? 24 * 3600;
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) throw new ApiError(401, "INIT_DATA_INVALID", "Telegram data is missing its signature.");
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheck).digest("hex");
  const a = Buffer.from(expected, "hex");
  let b: Buffer;
  try { b = Buffer.from(hash, "hex"); } catch { b = Buffer.alloc(0); }
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new ApiError(401, "INIT_DATA_INVALID", "Telegram data could not be verified.");

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || authDate <= 0)
    throw new ApiError(401, "INIT_DATA_INVALID", "Telegram data is missing a date.");
  if (now - authDate > maxAge)
    throw new ApiError(401, "INIT_DATA_EXPIRED", "Your Telegram session expired. Please reopen Flushii.");
  if (authDate - now > 300) throw new ApiError(401, "INIT_DATA_INVALID", "Telegram data is from the future.");

  let user: ValidatedInitData["user"];
  try { user = JSON.parse(params.get("user") ?? ""); } catch { throw new ApiError(401, "INIT_DATA_INVALID", "Telegram user is missing."); }
  if (!user || typeof user.id !== "number" || typeof user.first_name !== "string")
    throw new ApiError(401, "INIT_DATA_INVALID", "Telegram user is invalid.");
  return { user, authDate, startParam: params.get("start_param") ?? undefined };
}
