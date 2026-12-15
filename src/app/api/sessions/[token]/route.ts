import type { NextRequest } from "next/server";
import { optionalUser } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { getSession, viewSession } from "@/lib/server/sessions";

type Ctx = { params: Promise<{ token: string }> };

/** Public (invitation preview) – identity is optional and only used to personalise the view. */
export const GET = handle(async (req: NextRequest, ctx: Ctx) => {
  const { token } = await ctx.params;
  return json(viewSession(getSession(token), optionalUser(req)));
});
