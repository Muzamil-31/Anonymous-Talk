import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET as profile } from "@/app/api/users/profile/route";
import { GET as availability } from "@/app/api/users/check-username/route";
import { GET as settings, PATCH as update } from "@/app/api/users/accept-messages/route";
import { GET as inbox } from "@/app/api/messages/route";
import { POST as send } from "@/app/api/messages/send/route";
import { DELETE, PATCH } from "@/app/api/messages/[messageId]/route";
import { MAX_JSON_BYTES } from "@/constants/http";
import { ApiError } from "@/utils/api-error";

const db = vi.hoisted(() => ({
  user: vi.fn(), change: vi.fn(), exists: vi.fn(), session: vi.fn(), find: vi.fn(),
  save: vi.fn(), mark: vi.fn(), remove: vi.fn(), notify: vi.fn(), limit: vi.fn(), after: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(), after: db.after,
}));
vi.mock("@/lib/db", () => ({
  connectDatabase: async () => ({ transaction: (run: (session: object) => unknown) => run({}) }),
}));
vi.mock("@/lib/auth", () => ({ getAuthSession: db.session }));
vi.mock("@/lib/rate-limit", () => ({ enforceLimit: db.limit, limitVisitor: vi.fn() }));
vi.mock("@/models/user.model", () => ({
  User: { findOne: db.user, findOneAndUpdate: db.change, exists: db.exists },
}));
vi.mock("@/models/message.model", () => ({
  Message: class {
    constructor(private input: unknown) {}
    _id = { toHexString: () => "synthetic" };
    async save() { db.save(this.input); }
    static find = db.find;
    static updateOne = db.mark;
    static deleteOne = db.remove;
  },
}));
vi.mock("@/services/email.service", () => ({ sendFeedbackNotification: db.notify }));

const origin = "https://talk.invalid";
const recipient = new Types.ObjectId();
const id = recipient.toHexString();
const messageId = new Types.ObjectId().toHexString();
const context = { params: Promise.resolve({ messageId }) };
const flags = { acceptsMessages: true, feedbackNotifications: false };
const post = { username: "sample", content: "Hello!" };
const select = (value: unknown) => ({ select: async () => value });

function request(method = "GET", body?: unknown, search = "", source = origin) {
  return new NextRequest(origin + "/api/messages" + search, {
    method, headers: { origin: source, "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  db.session.mockResolvedValue({ user: { id } });
  db.user.mockReturnValue(select({ ...flags, username: "sample", isVerified: true, email: "private@example.org" }));
  db.change.mockReturnValue(select({ ...flags, _id: recipient }));
});

it("normalizes public username checks and rejects duplicate or injected parameters", async () => {
  db.exists.mockResolvedValue({ _id: recipient });
  const result = await availability(request("GET", undefined, "?username=Sample"));
  expect((await result.json()).data).toEqual({ available: false });
  expect(db.exists).toHaveBeenCalledWith({ username: "sample" });
  for (const query of ["?username=a&username=b", "?username[$ne]=x"]) {
    expect((await availability(request("GET", undefined, query))).status).toBe(422);
  }
});

it("restricts profile and settings to public DTO fields and owner updates", async () => {
  expect((await (await profile(request())).json()).data).toEqual({ ...flags, username: "sample", isVerified: true });
  expect((await (await settings(request())).json()).data).toEqual(flags);
  db.change.mockReturnValue(select({ ...flags, acceptsMessages: false }));
  const result = await update(request("PATCH", { acceptsMessages: false }));
  expect((await result.json()).data.acceptsMessages).toBe(false);
  expect(db.change).toHaveBeenCalledWith({ _id: id, isVerified: true },
    { $set: { acceptsMessages: false } }, expect.objectContaining({ runValidators: true }));
  expect((await update(request("PATCH", { isVerified: true }))).status).toBe(422);
});

it("requires authentication on every private operation", async () => {
  db.session.mockResolvedValue(null);
  for (const response of await Promise.all([
    profile(request()), settings(request()), update(request("PATCH", { acceptsMessages: false })),
    inbox(request()), PATCH(request("PATCH", { isRead: true }), context), DELETE(request("DELETE"), context),
  ])) expect(response.status).toBe(401);
  for (const operation of [db.find, db.user, db.change, db.mark, db.remove]) expect(operation).not.toHaveBeenCalled();
});

it("stores only recipient and content, locking the accepting user inside the transaction", async () => {
  expect((await send(request("POST", post))).status).toBe(201);
  expect(db.change).toHaveBeenCalledWith({ username: post.username, isVerified: true, acceptsMessages: true },
    { $inc: { __v: 1 } }, expect.objectContaining({ session: expect.any(Object) }));
  expect(db.save).toHaveBeenCalledWith({ recipient, content: post.content });
  expect(db.after).not.toHaveBeenCalled();
});

it("keeps successful submissions independent of notification scheduling failure", async () => {
  db.change.mockReturnValue(select({ _id: recipient, feedbackNotifications: true }));
  db.after.mockImplementationOnce(() => { throw new Error("offline"); });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect((await send(request("POST", post))).status).toBe(201);
    expect(warn).toHaveBeenCalledWith("Feedback notification could not be scheduled.");
  } finally { warn.mockRestore(); }
});

it("rejects opt-out, spoofed identity, cross-origin submission and exhausted quotas", async () => {
  db.change.mockReturnValue(select(null));
  expect((await send(request("POST", post))).status).toBe(404);
  expect((await send(request("POST", { ...post, sender: id }))).status).toBe(422);
  expect((await send(request("POST", post, "", "https://evil.invalid"))).status).toBe(403);
  db.limit.mockRejectedValueOnce(new ApiError("RATE_LIMITED"));
  expect((await send(request("POST", post))).status).toBe(429);
  expect(db.save).not.toHaveBeenCalled();
});

it("paginates with a timestamp and id tie-breaker under the authenticated recipient", async () => {
  const createdAt = new Date(1700000000000);
  const row = { _id: new Types.ObjectId(messageId), content: "Hi", isRead: false, createdAt };
  const query = { or: vi.fn(), select: vi.fn().mockReturnThis(), sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(), lean: vi.fn().mockResolvedValue([row, row]) };
  db.find.mockReturnValue(query);
  const result = await inbox(request("GET", undefined, "?limit=1"));
  const { data } = await result.json();
  expect(data.messages).toHaveLength(1);
  expect(data.nextCursor).toBe("1700000000000." + messageId);
  expect(query.limit).toHaveBeenCalledWith(2);
  expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
  query.lean.mockResolvedValue([]);
  const next = await inbox(request("GET", undefined, "?cursor=" + data.nextCursor));
  expect((await next.json()).data.nextCursor).toBeNull();
  expect(db.find).toHaveBeenLastCalledWith({ recipient: id });
  expect(query.or).toHaveBeenCalledWith([{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: row._id } }]);
});

function deleteRequest(body?: string) {
  return new NextRequest(origin + "/api/messages/" + messageId, {
    method: "DELETE", headers: { origin }, body,
  });
}

it.each([undefined, ""])("accepts DELETE with zero bytes, body %j", async body => {
  const req = deleteRequest(body);
  expect(req.body === null).toBe(body === undefined);
  db.remove.mockResolvedValue({ deletedCount: 1 });
  expect((await DELETE(req, context)).status).toBe(200);
  expect(db.remove).toHaveBeenCalledExactlyOnceWith({ _id: messageId, recipient: id });
});

it.each(["{}", "null", " ", "\uFEFF"])("rejects nonempty DELETE content %#", async body => {
  const response = await DELETE(deleteRequest(body), context);
  expect(response.status).toBe(422);
  expect((await response.json()).code).toBe("INVALID_REQUEST");
  expect(db.remove).not.toHaveBeenCalled();
});

it("enforces the DELETE stream byte limit without Content-Length", async () => {
  const req = deleteRequest("x".repeat(MAX_JSON_BYTES + 1));
  expect(req.headers.has("content-length")).toBe(false);
  const response = await DELETE(req, context);
  expect(response.status).toBe(413);
  expect((await response.json()).code).toBe("PAYLOAD_TOO_LARGE");
  expect(db.remove).not.toHaveBeenCalled();
});

it.each([0, 1])("scopes read and delete operations to owner, matched count %i", async count => {
  db.mark.mockResolvedValue({ matchedCount: count });
  db.remove.mockResolvedValue({ deletedCount: count });
  const filter = { _id: messageId, recipient: id };
  expect((await PATCH(request("PATCH", { isRead: true }), context)).status).toBe(count ? 200 : 404);
  expect((await DELETE(request("DELETE"), context)).status).toBe(count ? 200 : 404);
  expect(db.mark).toHaveBeenCalledWith(filter, { $set: { isRead: true } }, { runValidators: true });
  expect(db.remove).toHaveBeenCalledWith(filter);
});
