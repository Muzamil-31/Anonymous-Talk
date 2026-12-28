import { beforeEach, expect, it, vi } from "vitest";
import { guardApiRequest, validateJson, validateQuery } from "@/utils/request-validator";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { sendMessageSchema, messageQuerySchema } from "@/schemas/message.schema";
import { signUpSchema, verifyOtpSchema } from "@/schemas/auth.schema";
import { availabilitySchema } from "@/schemas/user.schema";
import { hashPassword, hashReplacementPassword, verifyPassword } from "@/services/password.service";
import { MAX_JSON_BYTES } from "@/constants/http";

vi.mock("server-only", () => ({}));

const origin = "https://talk.invalid";
const email = "user@example.org";
const signup = { email, username: "Example", password: "🌻".repeat(18) };

beforeEach(() => { vi.stubEnv("APP_URL", origin); });

it("accepts exactly 72 UTF-8 bytes and rejects overflow or malformed Unicode", () => {
  expect(signUpSchema.parse(signup).username).toBe("example");
  for (const password of [signup.password + "a", "short", "x".repeat(12) + "\ud800"]) {
    expect(signUpSchema.safeParse({ ...signup, password }).success).toBe(false);
  }
});

it("checks real bcrypt hashes and prevents replacement with the same password", async () => {
  const hash = await hashPassword(signup.password);
  expect(await verifyPassword(signup.password, hash)).toBe(true);
  expect(await verifyPassword(signup.password + "a", hash)).toBe(false);
  await expect(hashReplacementPassword(signup.password, hash)).rejects.toMatchObject({ status: 422 });
});

it("keeps OTP leading zeroes and rejects coercion", () => {
  expect(verifyOtpSchema.parse({ email, otp: "000001" }).otp).toBe("000001");
  for (const otp of [123456, "12345", "1234567", " 123456", { $ne: null }]) {
    expect(verifyOtpSchema.safeParse({ email, otp }).success).toBe(false);
  }
});

it.each(["", "  ", "\u200b", "hello\u202e", "x".repeat(1001)])("rejects unsafe content %#", content => {
  expect(sendMessageSchema.safeParse({ username: "example", content }).success).toBe(false);
});

it.each(["limit=0", "limit=101", "limit=1&limit=2", "cursor=bad", "recipient=other"])(
  "rejects unsafe inbox queries %s", query => {
    expect(() => validateQuery(messageQuerySchema, new URLSearchParams(query))).toThrow();
  });

it.each([undefined, "null", "https://talk.invalid.evil", "https://sub.talk.invalid"])(
  "denies writes from %s", value => {
    const headers = new Headers();
    if (value) headers.set("Origin", value);
    expect(() => guardApiRequest(new Request(origin, { method: "DELETE", headers }))).toThrow();
  });

it("blocks cross-site fetch metadata and production HTTP", () => {
  expect(() => guardApiRequest(new Request(origin, { headers: { "sec-fetch-site": "cross-site" } }))).toThrow();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("APP_URL", "http://talk.invalid");
  expect(() => guardApiRequest(new Request(origin))).toThrow();
});

it.each([
  ["{", 400], ['{"__proto__":{}}', 422], ['{"email":{"$gt":""}}', 422],
  [JSON.stringify({ ...signup, isVerified: true }), 422],
  ["🌻".repeat(MAX_JSON_BYTES / 4 + 1), 413],
] as const)("rejects malformed, oversized and injected bodies %#", async (body, status) => {
  const request = new Request(origin, { method: "POST", headers: { "content-type": "application/json" }, body });
  await expect(validateJson(signUpSchema, request)).rejects.toMatchObject({ status });
});

it("rejects sensitive DTO fields and sanitizes driver errors", async () => {
  expect(() => apiSuccess(availabilitySchema, { available: true, passwordHash: "private" })).toThrow();
  const response = handleApiError(new Error("private"));
  expect(response.status).toBe(500);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).not.toContain("private");
});
