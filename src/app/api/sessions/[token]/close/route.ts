import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { closeSession, getSession, viewSession } from "@/lib/server/sessions";

export const POST = handle(async (req: NextRequest, ctx: { params: Promise<{ token: string }> }) => {
  const user = requireUser(req);
  const rec = getSession((await ctx.params).token);
  closeSession(rec, user);
  return json(viewSession(rec, user));
});
