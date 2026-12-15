import type { ApiErrorCode } from "@/lib/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const E = {
  unauthorized: (m = "Please open Flushii from Telegram.") => new ApiError(401, "UNAUTHORIZED", m),
  notFound: (m = "We couldn't find that.") => new ApiError(404, "NOT_FOUND", m),
  forbidden: (m = "You can't do that here.") => new ApiError(403, "FORBIDDEN", m),
  validation: (m: string) => new ApiError(400, "VALIDATION", m),
};
