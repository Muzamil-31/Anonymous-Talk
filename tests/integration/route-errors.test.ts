import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...nextauth]/route";
import { POST as signup } from "@/app/api/auth/sign-up/route";
import { POST as verify } from "@/app/api/auth/verify-otp/route";
import { POST as resend } from "@/app/api/auth/resend-otp/route";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { GET as profile } from "@/app/api/users/profile/route";
import { GET as check } from "@/app/api/users/check-username/route";
import { GET as settings, PATCH as update } from "@/app/api/users/accept-messages/route";
import { GET as inbox } from "@/app/api/messages/route";
import { POST as send } from "@/app/api/messages/send/route";
import { PATCH as mark, DELETE as remove } from "@/app/api/messages/[messageId]/route";
import { POST as suggest } from "@/app/api/suggest-messages/route";
import { databaseError } from "@/utils/database-error";

const reject = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ default: () => reject }));
vi.mock("@/config/auth", () => ({ getAuthOptions: () => ({}) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/rate-limit", () => ({
  enforceLimit: vi.fn(), limitVisitor: vi.fn(), limitAuthRequest: vi.fn(), visitorBucket: () => "shared",
}));
vi.mock("@/services/auth.service", () => ({
  registerUser: reject, verifyRegistration: reject, resendVerification: reject,
  registrationCookie: { name: "registration" }, registrationBrowser: () => "browser",
}));
vi.mock("@/services/password-reset.service", () => ({ requestPasswordReset: reject, resetPassword: reject }));
vi.mock("@/services/user.service", () => ({
  isUsernameAvailable: reject, getOwnProfile: reject, getMessageSettings: reject, updateMessageSettings: reject,
}));
vi.mock("@/services/message.service", () => ({
  submitMessage: reject, getInbox: reject, markMessageRead: reject, deleteMessage: reject,
}));
vi.mock("@/services/ai.service", () => ({ suggestQuestions: reject }));

const origin = "https://talk.invalid";
const email = "sample@example.org";
const password = "synthetic password";
const message = { params: Promise.resolve({ messageId: "a".repeat(24) }) };
function request(method = "GET", body?: object, query = "") {
  return new NextRequest(origin + "/api/" + query, {
    method, body: JSON.stringify(body), headers: { origin, "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  reject.mockRejectedValue(new Error("mongodb://private:secret@synthetic.invalid/records"));
});

const cases = [
  ["auth session", () => authGet(request(), { params: Promise.resolve({ nextauth: ["session"] }) })],
  ["auth signout", () => authPost(request("POST", { csrfToken: "synthetic" }),
    { params: Promise.resolve({ nextauth: ["signout"] }) })],
  ["sign up", () => signup(request("POST", { username: "sample", email, password }))],
  ["verify", () => verify(request("POST", { email, otp: "000001" }))],
  ["resend", () => resend(request("POST", { email }))],
  ["forgot", () => forgot(request("POST", { email }))],
  ["reset", () => reset(request("POST", { token: "a".repeat(64), newPassword: password }))],
  ["profile", () => profile(request())],
  ["username", () => check(request("GET", undefined, "?username=sample"))],
  ["read settings", () => settings(request())],
  ["change settings", () => update(request("PATCH", { acceptsMessages: false }))],
  ["inbox", () => inbox(request())],
  ["submit", () => send(request("POST", { username: "sample", content: "Hello" }))],
  ["mark read", () => mark(request("PATCH", { isRead: true }), message)],
  ["delete", () => remove(request("DELETE"), message)],
  ["suggest", () => suggest(request("POST", {}))],
] as const;

it.each(cases)("contains unexpected async failures in %s", async (_, invoke) => {
  const response = await invoke();
  expect(reject).toHaveBeenCalledTimes(1);
  expect(response.status).toBe(500);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    success: false, code: "INTERNAL_ERROR", message: "Unable to complete the request.",
  });
});

it("returns a retryable 503 without connection details", async () => {
  reject.mockRejectedValueOnce(databaseError(new Error("private connection details")));
  const response = await inbox(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    success: false, code: "UNAVAILABLE", message: "Service temporarily unavailable. Please try again later.",
  });
});
