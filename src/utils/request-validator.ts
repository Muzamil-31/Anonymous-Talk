import "server-only";

import type { z } from "zod";
import { MAX_JSON_BYTES } from "../constants/http";
import { getAppUrl } from "../config/env";
import { ApiError, RequestValidationError } from "./api-error";

export function guardApiRequest(request: Request, allowQuery = false) {
  const origin = getAppUrl();
  if (process.env.NODE_ENV === "production" && !origin.startsWith("https://")) {
    throw new ApiError("UNAVAILABLE");
  }
  const source = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const read = request.method === "GET" || request.method === "HEAD";
  if ((!read || source !== null) && source !== origin) throw new ApiError("FORBIDDEN");
  if (site && site !== "same-origin" && !(read && site === "none")) {
    throw new ApiError("FORBIDDEN");
  }
  const query = new URL(request.url).search;
  if ((!allowQuery && query) || query.length > 2048) throw new RequestValidationError();
  const encoding = request.headers.get("content-encoding");
  if (encoding && encoding !== "identity") throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
}

function checkKey(key: string) {
  if (key.startsWith("$") || key.includes(".") ||
      ["__proto__", "prototype", "constructor"].includes(key)) {
    throw new RequestValidationError();
  }
}

// Also accepts awaited App Router route params.
export function validateRequest<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new RequestValidationError();
  return result.data;
}

export function validateQuery<T>(schema: z.ZodType<T>, params: URLSearchParams): T {
  const fields = new Map<string, string>();
  for (const [key, value] of params) {
    checkKey(key);
    if (fields.has(key)) throw new RequestValidationError();
    fields.set(key, value);
  }
  return validateRequest(schema, Object.fromEntries(fields));
}

export async function validateJson<T>(schema: z.ZodType<T>, request: Request): Promise<T> {
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  const text = await readLimitedText(request);
  let body: unknown;
  try {
    body = JSON.parse(text, (key, value: unknown) => {
      checkKey(key);
      return value;
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("INVALID_JSON");
  }
  return validateRequest(schema, body);
}

export async function readLimitedText(request: Request, { preserveBOM = false } = {}): Promise<string> {
  if (Number(request.headers.get("content-length")) > MAX_JSON_BYTES) {
    throw new ApiError("PAYLOAD_TOO_LARGE");
  }
  if (!request.body) throw new ApiError("INVALID_JSON");

  // Count actual bytes as chunked requests can omit Content-Length.
  const reader = request.body.getReader();
  // Disabling BOM handling keeps the marker in the text for zero-byte checks.
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: preserveBOM });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_JSON_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw new ApiError("PAYLOAD_TOO_LARGE");
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("INVALID_JSON");
  } finally {
    reader.releaseLock();
  }
}
