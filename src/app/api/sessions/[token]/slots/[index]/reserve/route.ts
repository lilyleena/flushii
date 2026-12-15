import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { getSession, releaseSlot, reserveSlot, viewSession } from "@/lib/server/sessions";

type Ctx = { params: Promise<{ token: string; index: string }> };

export const POST = handle(async (req: NextRequest, ctx: Ctx) => {
  const user = requireUser(req);
  const { token, index } = await ctx.params;
  const rec = getSession(token);
  reserveSlot(rec, user, Number(index));
  return json(viewSession(rec, user));
});

export const DELETE = handle(async (req: NextRequest, ctx: Ctx) => {
  const user = requireUser(req);
  const { token, index } = await ctx.params;
  const rec = getSession(token);
  releaseSlot(rec, user, Number(index));
  return json(viewSession(rec, user));
});
