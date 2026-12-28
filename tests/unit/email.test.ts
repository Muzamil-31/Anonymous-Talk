import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  sendFeedbackNotification, sendPasswordChangedEmail, sendPasswordResetEmail,
  sendVerificationEmail, sendWelcomeEmail,
} from "@/services/email.service";

const send = vi.fn<typeof fetch>();
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal("fetch", send);
  vi.stubEnv("EMAIL_PROVIDER", "brevo");
  vi.stubEnv("BREVO_API_KEY", "synthetic-key");
  vi.stubEnv("EMAIL_FROM", "Anonymous Talk <from@example.org>");
  vi.stubEnv("RESEND_API_KEY", undefined);
  send.mockReset().mockImplementation(async () => Response.json({ messageId: "accepted" }, { status: 201 }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function payload(index = 0) {
  return JSON.parse(String(send.mock.calls[index][1]?.body));
}

const to = "recipient@example.org";
const deliveries = [
  ["verification", () => sendVerificationEmail(to, "000001", "test")],
  ["resend", () => sendVerificationEmail(to, "000002", "next")],
  ["welcome", () => sendWelcomeEmail(to, "test")],
  ["password reset", () => sendPasswordResetEmail(to, "https://example.org/reset", 15, "test")],
  ["password changed", () => sendPasswordChangedEmail(to, "test")],
  ["feedback", () => sendFeedbackNotification(to, "test")],
] as const;

it.each(deliveries)("handles both rejected promises and provider errors for %s", async (_, deliver) => {
  send.mockRejectedValueOnce(new Error("sensitive request"))
    .mockResolvedValueOnce(new Response("sensitive response", { status: 500 }));
  await expect(deliver()).resolves.toBe(false);
  await expect(deliver()).resolves.toBe(false);
  await expect(deliver()).resolves.toBe(true);
  expect(send).toHaveBeenCalledTimes(3);
  expect(send).toHaveBeenCalledWith("https://api.brevo.com/v3/smtp/email", expect.objectContaining({
    method: "POST", redirect: "error", cache: "no-store", signal: expect.any(AbortSignal),
    headers: { "api-key": "synthetic-key", "Content-Type": "application/json", Accept: "application/json" },
  }));
  expect(payload()).toEqual({
    sender: { name: "Anonymous Talk", email: "from@example.org" }, to: [{ email: to }],
    subject: expect.stringMatching(/\S/), htmlContent: expect.stringMatching(/\S/), textContent: expect.stringMatching(/\S/),
    headers: { idempotencyKey: expect.stringMatching(/^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/) },
  });
  expect(payload(2).headers).toEqual(payload().headers);
});

it("sends the current code and distinguishes each OTP generation", async () => {
  await sendVerificationEmail(to, "000001", "first");
  await sendVerificationEmail(to, "000002", "second");
  expect(payload(1).headers.idempotencyKey).not.toBe(payload().headers.idempotencyKey);
  for (const field of ["htmlContent", "textContent"]) {
    expect(payload()[field]).toContain("000001");
    expect(payload(1)[field]).toContain("000002");
    expect(payload(1)[field]).not.toContain("000001");
  }
});

it("preserves reset links and keeps private feedback out of the notification", async () => {
  const link = "https://example.org/reset#token=synthetic";
  await sendPasswordResetEmail(to, link, 15, "reset");
  await sendFeedbackNotification(to, "private-message-id");
  expect(payload().htmlContent).toContain(link);
  expect(payload().textContent).toContain(link);
  expect(payload(1).textContent).toBe("You received anonymous feedback. Sign in to your private inbox to read it.");
  expect(JSON.stringify(payload(1))).not.toContain("private-message-id");
});

it.each([200, 400, 401, 403, 429, 503])("rejects HTTP %i without retrying or logging provider data", async status => {
  vi.stubEnv("NODE_ENV", "development");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  send.mockResolvedValueOnce(Response.json({ messageId: "sensitive" }, { status }));
  await expect(sendVerificationEmail(to, "000001", "test")).resolves.toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  const reason = status === 401 || status === 403 ? "authentication_failed" :
    status === 429 ? "provider_rate_limited" : "provider_rejected";
  expect(warn.mock.calls).toEqual([["[Email]", reason]]);
});

it.each(["{", "{}", '{"messageId":"  "}', '{"messageId":42}'])("rejects invalid 201 response %#", async body => {
  send.mockResolvedValueOnce(new Response(body, { status: 201 }));
  await expect(sendWelcomeEmail(to, "user")).resolves.toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
});

it("bounds dispatch to ten seconds and never retries a timeout", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  send.mockRejectedValueOnce(new DOMException("sensitive", "TimeoutError"));
  await expect(sendWelcomeEmail(to, "user")).resolves.toBe(false);
  expect(timeout).toHaveBeenCalledWith(10_000);
  expect(send.mock.calls[0][1]?.signal).toBe(timeout.mock.results[0].value);
  expect(send).toHaveBeenCalledTimes(1);
});

it("does not dispatch or emit provider diagnostics in production when configuration is missing", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BREVO_API_KEY", undefined);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(sendWelcomeEmail(to, "user")).resolves.toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

it("contains template failures before provider dispatch", async () => {
  await expect(sendVerificationEmail(to, "invalid", "test")).resolves.toBe(false);
  expect(send).not.toHaveBeenCalled();
});
