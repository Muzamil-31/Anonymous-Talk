import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST as signup } from "@/app/api/auth/sign-up/route";
import { POST as verify } from "@/app/api/auth/verify-otp/route";
import { POST as resend } from "@/app/api/auth/resend-otp/route";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { POST as auth } from "@/app/api/auth/[...nextauth]/route";
import { getAuthOptions } from "@/config/auth";
import { authenticateCredentials } from "@/services/auth.service";

const m = vi.hoisted(() => ({
  find: vi.fn(), exists: vi.fn(), save: vi.fn(), update: vi.fn(),
  issue: vi.fn(), consume: vi.fn(), compare: vi.fn(), send: vi.fn(), after: vi.fn(),
  previous: vi.fn(), lookup: vi.fn(), remove: vi.fn(), replace: vi.fn(),
  set: vi.fn(), limit: vi.fn(), handler: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ default: () => m.handler }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "b".repeat(64) }), set: m.set }),
}));
vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(), after: m.after,
}));
vi.mock("@/lib/db", () => ({
  connectDatabase: async () => ({ transaction: (run: (session: object) => unknown) => run({}) }),
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceLimit: m.limit, limitVisitor: vi.fn(), limitAuthRequest: vi.fn(),
}));
vi.mock("@/lib/brevo", () => ({ sendBrevoEmail: m.send }));
vi.mock("@/services/password.service", () => ({
  hashPassword: async () => "syntheticHash", verifyPassword: m.compare,
  hashReplacementPassword: async () => "replacement",
}));
vi.mock("@/services/otp.service", () => ({
  issueOtp: m.issue, consumeOtp: m.consume, registrationLifetimeSeconds: 86400,
}));
vi.mock("@/models/user.model", () => ({
  User: class {
    static findOne = m.find;
    static exists = m.exists;
    static updateOne = m.update;
    _id = new Types.ObjectId();
    constructor(input: object) { Object.assign(this, input); }
    async save() { await m.save(this); }
  },
}));
vi.mock("@/models/password-reset.model", () => ({
  PasswordReset: { findById: m.previous, findOne: m.lookup, deleteOne: m.remove, updateOne: m.replace },
}));

const origin = "https://talk.invalid";
const _id = new Types.ObjectId();
const id = _id.toHexString();
const email = "sample@example.org";
const password = "synthetic password";
const registration = { email, username: "sample", password };
const account = { _id, email, sessionVersion: 2, isVerified: true, passwordHash: "stored" };
const session = (value: unknown) => ({ session: async () => value });
const select = (value: unknown) => ({ select: () => value });
const post = (data: object) => new NextRequest(origin, {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(data),
});
async function deliver() {
  for (const [task] of m.after.mock.calls) await task();
}

beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  vi.stubEnv("AUTH_SECRET", "a".repeat(32));
  vi.stubEnv("OTP_SECRET", "o".repeat(32));
  m.find.mockReturnValue(session(null));
  m.exists.mockReturnValue(session(null));
  m.issue.mockResolvedValue({ code: "000001", generation: "synthetic" });
  m.send.mockResolvedValue(true);
  m.update.mockResolvedValue({ modifiedCount: 1 });
  m.compare.mockResolvedValue(true);
  m.previous.mockReturnValue(select(session(null)));
});

it("registers with a hashed password and sends only after commit", async () => {
  const response = await signup(post(registration));
  expect(response.status).toBe(202);
  expect((await response.json()).data).toBeNull();
  expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ email, username: "sample", passwordHash: "syntheticHash" }));
  expect(m.set).toHaveBeenCalledWith(expect.objectContaining({ httpOnly: true, sameSite: "strict" }));
  expect(m.send).not.toHaveBeenCalled();
  await deliver();
  expect(m.send).toHaveBeenCalledWith(expect.objectContaining({ to: email }),
    "verify-synthetic");
});

it.each(["email", "username", "email race", "username race"])("keeps duplicate %s indistinguishable", async kind => {
  if (kind === "email") m.find.mockReturnValue(session(account));
  if (kind === "username") m.exists.mockReturnValue(session({ _id }));
  const race = kind.endsWith(" race");
  if (race) m.save.mockRejectedValueOnce({ code: 11000, keyValue: { [kind.split(" ")[0]]: "private" } });
  const response = await signup(post({ ...registration, email: "  SAMPLE@Example.org ", username: " Sample " }));
  expect(m.find).toHaveBeenCalledWith({ email });
  if (kind !== "email") expect(m.exists).toHaveBeenCalledWith({ username: "sample" });
  expect(m.save).toHaveBeenCalledTimes(race ? 1 : 0);
  if (!race) expect(m.issue).not.toHaveBeenCalled();
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual({ success: true, message: "Request successful.", data: null });
  expect(m.after).not.toHaveBeenCalled();
});

it("reuses the pending record when restarting an eligible registration", async () => {
  const pending = { _id, email, isVerified: false, save: vi.fn() };
  m.find.mockReturnValueOnce(session(pending));
  m.exists.mockReturnValueOnce(session({ _id }));
  expect((await signup(post(registration))).status).toBe(202);
  expect(m.issue).toHaveBeenCalledWith(_id, "b".repeat(64), "registration", expect.any(Object));
  expect(pending.save).toHaveBeenCalledTimes(1);
  expect(m.save).not.toHaveBeenCalled();
});

it("normalizes email before storage, delivery, login and recovery lookup", async () => {
  const input = { ...registration, email: "  SaMple@EXAMPLE.org " };
  await signup(post(input));
  expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ email }));
  m.find.mockReturnValueOnce(select(null));
  await authenticateCredentials({ email: input.email, password });
  expect(m.find).toHaveBeenLastCalledWith({ email });
  m.find.mockReturnValueOnce(select(session(null)));
  await forgot(post({ email: input.email }));
  await deliver();
  expect(m.find).toHaveBeenLastCalledWith({ email, isVerified: true });
  expect(m.send).toHaveBeenCalledWith(expect.objectContaining({ to: email }), expect.any(String));
});

it.each(["invalid", "a@@example.org", "user@example.org\r\nBcc: other@example.org", { $ne: null }])(
  "rejects malformed email before database operations %#", async invalid => {
    const field = { email: invalid };
    for (const result of await Promise.all([
      signup(post({ ...registration, ...field })), forgot(post(field)),
      resend(post(field)), verify(post({ ...field, otp: "000001" })),
    ])) {
      expect(result.status).toBe(422);
      expect((await result.json()).code).toBe("INVALID_REQUEST");
    }
    expect(await authenticateCredentials({ ...field, password })).toBeNull();
    expect(m.find).not.toHaveBeenCalled();
    expect(m.exists).not.toHaveBeenCalled();
    expect(m.after).not.toHaveBeenCalled();
  });

it("keeps verification failures identical for unknown accounts and invalid challenges", async () => {
  m.exists.mockReturnValueOnce(session(null)).mockReturnValueOnce(session({ _id }));
  m.consume.mockResolvedValueOnce(false);
  const input = { email, otp: "000001" };
  const unknown = await verify(post(input));
  const invalid = await verify(post(input));
  expect([unknown.status, invalid.status]).toEqual([422, 422]);
  const error = await unknown.json();
  expect(error.code).toBe("INVALID_VERIFICATION");
  expect(error.message).toContain("latest code");
  expect(await invalid.json()).toEqual(error);
});

it("sanitizes rejected registration writes without scheduling an email", async () => {
  m.save.mockRejectedValueOnce(new Error("private driver error"));
  const response = await signup(post(registration));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    success: false, code: "UNAVAILABLE", message: "Service temporarily unavailable. Please try again later.",
  });
  expect(m.after).not.toHaveBeenCalled();
});

it("resends only for a pending account and verifies only a consumed code", async () => {
  m.exists.mockReturnValue(session({ _id }));
  expect((await resend(post({ email }))).status).toBe(202);
  expect(m.issue).toHaveBeenCalledWith(_id, "b".repeat(64), "resend", expect.any(Object));
  m.consume.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const input = { email, otp: "000001" };
  expect((await verify(post(input))).status).toBe(422);
  expect(m.update).not.toHaveBeenCalled();
  expect((await verify(post(input))).status).toBe(200);
  expect(m.set).toHaveBeenLastCalledWith(expect.objectContaining({
    path: "/", value: "", maxAge: 0, httpOnly: true, sameSite: "strict",
  }));
  expect(m.update).toHaveBeenCalledWith({ _id, isVerified: false }, { $set: { isVerified: true } },
    { session: expect.any(Object) });
  await deliver();
  expect(m.send).toHaveBeenCalledTimes(2);
});

it("preserves committed registrations on scheduler or delivery failures without logging provider details", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    m.after.mockImplementationOnce(() => { throw new Error("private"); });
    expect((await signup(post(registration))).status).toBe(202);
    m.send.mockRejectedValueOnce(new Error("private"));
    expect((await signup(post(registration))).status).toBe(202);
    await m.after.mock.calls[1][0]();
    expect(warn.mock.calls).toEqual([["Email scheduling failed."], ["Verification email delivery failed."]]);
  } finally { warn.mockRestore(); }
});

it("checks credentials even for unknown accounts and rejects unverified or incorrect logins", async () => {
  const input = { email, password };
  m.find.mockReturnValueOnce(select(null)).mockReturnValueOnce(select({ ...account, isVerified: false }))
    .mockReturnValue(select(account));
  expect(await authenticateCredentials(input)).toBeNull();
  expect(await authenticateCredentials(input)).toBeNull();
  m.compare.mockResolvedValueOnce(false);
  expect(await authenticateCredentials(input)).toBeNull();
  expect(await authenticateCredentials(input)).toEqual({ id, sessionVersion: 2 });
  expect(m.compare).toHaveBeenCalledTimes(4);
  expect(m.limit).toHaveBeenCalledWith({ scope: "login", subject: email, maximum: 5, seconds: 900 });
});

it("enforces secure cookies, absolute expiry, session version and safe redirects", async () => {
  const options = getAuthOptions();
  expect(options.useSecureCookies).toBe(true);
  const { jwt, session: publicSession, redirect } = options.callbacks!;
  const user = { id, sessionVersion: 2 };
  const token = await jwt!({ token: {}, user, account: null });
  expect(token.userId).toBe(id);
  const view = await publicSession!({ token, user: { ...user, email, emailVerified: null }, session: { user, expires: "" },
    newSession: {}, trigger: "update" });
  expect(view.user).toEqual({ id });
  expect(await redirect!({ url: "//evil.invalid", baseUrl: origin })).toBe(origin);
  expect(await redirect!({ url: "/dashboard", baseUrl: origin })).toBe(origin + "/dashboard");
  // v4 omits user at refresh even though its callback signature requires it.
  const refresh = (value: typeof token) => jwt!({
    token: value, account: null, user: undefined as never, trigger: "update", session: { userId: "other" },
  });
  m.find.mockReturnValue(select(account));
  expect(await refresh(token)).toEqual(token);
  await expect(refresh({ ...token, validUntil: Date.now() - 1 })).rejects.toThrow("Session unavailable");
  m.find.mockReturnValue(select({ sessionVersion: 3 }));
  await expect(refresh(token)).rejects.toThrow("Session unavailable");
});

it("rejects missing CSRF and oversized forms before forwarding a bounded login to NextAuth", async () => {
  const context = { params: Promise.resolve({ nextauth: ["callback", "credentials"] }) };
  const form = (body: string) => new NextRequest(origin, { method: "POST", body,
    headers: { origin, "content-type": "application/x-www-form-urlencoded" } });
  expect((await auth(form("email=test"), context)).status).toBe(422);
  expect((await auth(form("x".repeat(17000)), context)).status).toBe(413);
  expect(m.handler).not.toHaveBeenCalled();
  m.handler.mockResolvedValueOnce(new Response(null, { status: 204 }));
  const fields = new URLSearchParams({ email, password, csrfToken: "synthetic", json: "true" });
  expect((await auth(form(fields.toString()), context)).status).toBe(204);
  expect(await m.handler.mock.calls[0][0].text()).toBe(fields.toString());
});

it("returns the same recovery response for missing, cooling down and eligible accounts", async () => {
  m.find.mockReturnValueOnce(select(session(null))).mockReturnValue(select(session(account)));
  m.previous.mockReturnValueOnce(select(session({ resendAfter: new Date(Date.now() + 60000) })));
  const start = Date.now();
  for (let i = 0; i < 3; i++) {
    const response = await forgot(post({ email }));
    expect(response.status).toBe(202);
    expect((await response.json()).data).toBeNull();
    await m.after.mock.calls[i][0]();
  }
  expect(m.send).toHaveBeenCalledTimes(1);
  const text = m.send.mock.calls[0][0].text as string;
  const token = text.match(/https:\/\/talk\.invalid\/reset-password#token=([a-f0-9]{64})/)?.[1];
  if (!token) throw new Error("Expected a fragment token");
  const row = m.replace.mock.calls[0][1].$set;
  expect(row.tokenHash === createHash("sha256").update(token).digest("hex")).toBe(true);
  expect(row.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 900000);
  expect(row.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 900000);
  expect(row.sessionVersion).toBe(2);
});

it("consumes one unexpired reset, rotates the session version and prevents replay", async () => {
  const token = "f".repeat(64);
  const tokenHash = createHash("sha256").update(token).digest("hex");
  m.lookup.mockResolvedValueOnce(null).mockResolvedValue({ _id, sessionVersion: 2 });
  m.find.mockReturnValue(select(account));
  m.remove.mockResolvedValueOnce({ deletedCount: 1 }).mockResolvedValueOnce({ deletedCount: 0 });
  const run = () => reset(post({ token, newPassword: password }));
  const expired = await run();
  expect(expired.status).toBe(422);
  const failure = await expired.json();
  expect(failure.code).toBe("INVALID_RESET");
  expect(failure.message).toContain("new password reset link");
  expect(m.lookup).toHaveBeenCalledWith({ tokenHash, expiresAt: { $gt: expect.any(Date) } });
  expect((await run()).status).toBe(200);
  const replay = await run();
  expect(replay.status).toBe(422);
  expect(await replay.json()).toEqual(failure);
  expect(m.remove).toHaveBeenCalledWith({ _id, tokenHash, sessionVersion: 2, expiresAt: { $gt: expect.any(Date) } },
    { session: expect.any(Object) });
  expect(m.update).toHaveBeenCalledTimes(1);
  expect(m.update).toHaveBeenCalledWith({ _id, email, isVerified: true, sessionVersion: 2 },
    { $set: { passwordHash: "replacement" }, $inc: { sessionVersion: 1 } }, expect.objectContaining({ runValidators: true }));
  await deliver();
  expect(m.send).toHaveBeenCalledTimes(1);
});
