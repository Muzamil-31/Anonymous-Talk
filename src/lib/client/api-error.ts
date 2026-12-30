import { z } from "zod";
import { publicErrors, type ApiErrorCode } from "@/constants/http";

const clientMessages = {
  NETWORK_ERROR: "Unable to connect. Check your connection and try again.",
  INVALID_RESPONSE: "The server returned an unexpected response.",
} as const;

type ClientErrorCode = ApiErrorCode | keyof typeof clientMessages;

export class ApiClientError extends Error {
  constructor(readonly status: number, readonly code: ClientErrorCode) {
    super(code === "NETWORK_ERROR" || code === "INVALID_RESPONSE"
      ? clientMessages[code]
      : publicErrors[code][1]);
    this.name = "ApiClientError";
  }
}

const failureSchema = z.strictObject({
  success: z.literal(false),
  code: z.string(),
  message: z.string(),
});

function isPublicCode(code: string): code is ApiErrorCode {
  return Object.hasOwn(publicErrors, code);
}

export function responseError(status: number, body: unknown): ApiClientError {
  const result = failureSchema.safeParse(body);
  if (result.success) {
    const { code } = result.data;
    if (isPublicCode(code) && publicErrors[code][0] === status) {
      return new ApiClientError(status, code);
    }
  }
  return new ApiClientError(status, "INVALID_RESPONSE");
}

// Status zero means no HTTP response was received.
export function validated<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiClientError(0, "INVALID_REQUEST");
  return result.data;
}
