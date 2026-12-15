import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { handle, json, parseBody } from "@/lib/server/http";
import { createSession, listSessionsFor, viewSession } from "@/lib/server/sessions";
import { createSessionSchema } from "@/lib/schemas";

export const GET = handle(async (req: NextRequest) => json({ sessions: listSessionsFor(requireUser(req)) }));

export const POST = handle(async (req: NextRequest) => {
  const user = requireUser(req);
  const input = await parseBody(req, createSessionSchema);
  const rec = createSession(user, input);
  return json(viewSession(rec, user), { status: 201 });
});
