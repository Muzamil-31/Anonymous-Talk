import "client-only";

import { z } from "zod";
import { HTTP } from "@/constants/http";
import { suggestionResponseSchema } from "@/schemas/ai.schema";
import {
  forgotPasswordSchema, resendOtpSchema, resetPasswordSchema, signUpSchema, verifyOtpSchema,
} from "@/schemas/auth.schema";
import {
  inboxSchema, markReadSchema, messageParamsSchema, messageQuerySchema, sendMessageSchema,
} from "@/schemas/message.schema";
import {
  availabilitySchema, messageAcceptanceSchema, messageSettingsSchema, profileSchema, usernameQuerySchema,
} from "@/schemas/user.schema";
import type { ApiResponse } from "@/types/api";
import { ApiClientError, responseError, validated } from "./api-error";
import type { InboxPage } from "./query-keys";

type Success<T> = Extract<ApiResponse<T>, { success: true }>;
type RequestOptions = {
  signal?: AbortSignal;
  status?: typeof HTTP.OK | typeof HTTP.CREATED | typeof HTTP.ACCEPTED;
} & (
  | { method: "GET" | "DELETE"; body?: never }
  | { method: "POST" | "PATCH"; body: object }
);

const successSchema = z.strictObject({
  success: z.literal(true),
  message: z.literal("Request successful."),
  data: z.unknown(),
});

// Keep URL construction private. Only schema-checked parameters enter these paths.
async function request<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  { method, body, signal, status = HTTP.OK }: RequestOptions,
): Promise<Success<T>> {
  let response: Response | undefined;
  let payload: unknown;
  try {
    response = await fetch(path, {
      method,
      signal,
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      headers: body === undefined
        ? { Accept: "application/json" }
        : { Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Even DELETE and null-data responses use a JSON envelope in this API.
    const mediaType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (mediaType === "application/json") payload = await response.json();
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      throw new DOMException("Request cancelled.", "AbortError");
    }
    if (response) throw new ApiClientError(response.status, "INVALID_RESPONSE");
    throw new ApiClientError(0, "NETWORK_ERROR");
  }

  if (!response.ok) throw responseError(response.status, payload);
  const envelope = successSchema.safeParse(payload);
  if (response.status !== status || !envelope.success) {
    throw new ApiClientError(response.status, "INVALID_RESPONSE");
  }
  const data = schema.safeParse(envelope.data.data);
  if (!data.success) throw new ApiClientError(response.status, "INVALID_RESPONSE");
  return { success: true, message: envelope.data.message, data: data.data };
}

function authPost<S extends z.ZodObject>(
  path: `/api/auth/${string}`, schema: S, status: typeof HTTP.OK | typeof HTTP.ACCEPTED,
) {
  return async (input: z.input<S>, signal?: AbortSignal) =>
    request(path, z.null(), { method: "POST", status, body: validated(schema, input), signal });
}

// Sign-in, sign-out and session refresh belong to NextAuth's own CSRF-aware client.
export const apiClient = {
  signUp: authPost("/api/auth/sign-up", signUpSchema, HTTP.ACCEPTED),
  verifyOtp: authPost("/api/auth/verify-otp", verifyOtpSchema, HTTP.OK),
  resendOtp: authPost("/api/auth/resend-otp", resendOtpSchema, HTTP.ACCEPTED),
  forgotPassword: authPost("/api/auth/forgot-password", forgotPasswordSchema, HTTP.ACCEPTED),
  resetPassword: authPost("/api/auth/reset-password", resetPasswordSchema, HTTP.OK),

  async checkUsername(username: string, signal?: AbortSignal) {
    const query = new URLSearchParams(validated(usernameQuerySchema, { username }));
    return request(`/api/users/check-username?${query}`, availabilitySchema, { method: "GET", signal });
  },
  profile(signal?: AbortSignal) {
    return request("/api/users/profile", profileSchema, { method: "GET", signal });
  },
  settings(signal?: AbortSignal) {
    return request("/api/users/accept-messages", messageSettingsSchema, { method: "GET", signal });
  },
  async updateSettings(input: z.input<typeof messageAcceptanceSchema>, signal?: AbortSignal) {
    return request("/api/users/accept-messages", messageSettingsSchema, {
      method: "PATCH", body: validated(messageAcceptanceSchema, input), signal,
    });
  },
  async inbox(page: InboxPage = {}, signal?: AbortSignal) {
    const { cursor, limit } = validated(messageQuerySchema, page);
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set("cursor", cursor);
    return request(`/api/messages?${query}`, inboxSchema, { method: "GET", signal });
  },
  async sendMessage(input: z.input<typeof sendMessageSchema>, signal?: AbortSignal) {
    return request("/api/messages/send", z.null(), {
      method: "POST", status: HTTP.CREATED, body: validated(sendMessageSchema, input), signal,
    });
  },
  async markRead(messageId: string, signal?: AbortSignal) {
    const params = validated(messageParamsSchema, { messageId });
    return request(`/api/messages/${params.messageId}`, z.null(), {
      method: "PATCH", body: validated(markReadSchema, { isRead: true }), signal,
    });
  },
  async deleteMessage(messageId: string, signal?: AbortSignal) {
    const params = validated(messageParamsSchema, { messageId });
    return request(`/api/messages/${params.messageId}`, z.null(), { method: "DELETE", signal });
  },
  suggestMessages(signal?: AbortSignal) {
    return request("/api/suggest-messages", suggestionResponseSchema, { method: "POST", body: {}, signal });
  },
};
