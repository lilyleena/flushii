import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { handle, json, parseBody } from "@/lib/server/http";
import { getSession, reconcileHeld, viewSession } from "@/lib/server/sessions";

const body = z.object({ held: z.array(z.number().int().min(0).max(63)).max(64) });

/** Host only: lists the slots whose photos the host's browser still holds; the rest are reset to empty. */
export const POST = handle(async (req: NextRequest, ctx: { params: Promise<{ token: string }> }) => {
  const user = requireUser(req);
  const { held } = await parseBody(req, body);
  const rec = getSession((await ctx.params).token);
  const lost = reconcileHeld(rec, user, held);
  return json({ lost, session: viewSession(rec, user) });
});
