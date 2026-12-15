import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { handle, json, parseBody } from "@/lib/server/http";
import { completeSlot, getSession, viewSession } from "@/lib/server/sessions";

const body = z.object({ pid: z.string().max(40).optional() });

/** Host only: confirms the host's browser holds this slot's photo in memory. Metadata only. */
export const POST = handle(async (req: NextRequest, ctx: { params: Promise<{ token: string; index: string }> }) => {
  const user = requireUser(req);
  const { token, index } = await ctx.params;
  const { pid } = await parseBody(req, body);
  const rec = getSession(token);
  completeSlot(rec, user, Number(index), pid);
  return json(viewSession(rec, user));
});
