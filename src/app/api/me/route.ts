import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { handle, json, parseBody } from "@/lib/server/http";
import { deleteUserData, meDTO } from "@/lib/server/sessions";
import { prefsSchema } from "@/lib/schemas";

export const GET = handle(async (req: NextRequest) => json(meDTO(requireUser(req))));

export const PATCH = handle(async (req: NextRequest) => {
  const user = requireUser(req);
  const patch = await parseBody(req, prefsSchema);
  user.prefs = { ...user.prefs, ...patch };
  db().save();
  return json(meDTO(user));
});

export const DELETE = handle(async (req: NextRequest) => {
  deleteUserData(requireUser(req));
  return json({ ok: true });
});
