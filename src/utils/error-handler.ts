import "server-only";

import { ApiError } from "./api-error";
import { apiError } from "./api-response";
import { DatabaseUnavailableError } from "./database-error";

export function handleApiError(error: unknown): Response {
  if (error instanceof ApiError) return apiError(error.code);
  if (error instanceof DatabaseUnavailableError) return apiError("UNAVAILABLE");

  // Never serialize an exception, driver error, raw Zod issue or stack trace.
  return apiError("INTERNAL_ERROR");
}
