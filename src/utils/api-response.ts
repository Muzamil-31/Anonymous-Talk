import "server-only";

import type { z } from "zod";
import { HTTP, publicErrors, type ApiErrorCode } from "../constants/http";
import type { ApiResponse } from "../types/api";
import { ApiError } from "./api-error";

const headers = { "Cache-Control": "no-store" };
type SuccessStatus = typeof HTTP.OK | typeof HTTP.CREATED | typeof HTTP.ACCEPTED;

// Require a dedicated public DTO schema. Never reuse credential input schemas.
export function apiSuccess<T>(
  publicSchema: z.ZodType<T>,
  value: unknown,
  status: SuccessStatus = HTTP.OK,
): Response {
  const parsed = publicSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("INTERNAL_ERROR");

  const body: ApiResponse<T> = {
    success: true,
    message: "Request successful.",
    data: parsed.data,
  };
  return Response.json(body, { status, headers });
}

export function apiError(code: ApiErrorCode): Response {
  const [status, message] = publicErrors[code];
  const body: ApiResponse<never> = { success: false, message, code };
  return Response.json(body, { status, headers });
}
