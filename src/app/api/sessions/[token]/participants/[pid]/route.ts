import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { getSession, removeParticipant, viewSession } from "@/lib/server/sessions";

export const DELETE = handle(async (req: NextRequest, ctx: { params: Promise<{ token: string; pid: string }> }) => {
  const user = requireUser(req);
  const { token, pid } = await ctx.params;
  const rec = getSession(token);
  removeParticipant(rec, user, pid);
  return json(viewSession(rec, user));
});
