import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ApiError } from "./errors";

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response> | Response) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, { status: e.status });
      if (e instanceof ZodError)
        return json({ error: { code: "VALIDATION", message: e.issues[0]?.message ?? "Invalid input" } }, { status: 400 });
      console.error("[api]", e);
      return json({ error: { code: "INTERNAL", message: "Something went wrong on our side." } }, { status: 500 });
    }
  };
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new ApiError(400, "VALIDATION", "Request body must be JSON."); }
  return schema.parse(raw);
}
