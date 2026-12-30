import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/client/api-client";

vi.mock("client-only", () => ({}));

const send = vi.fn<typeof fetch>();
const id = "a".repeat(24);
const settings = { acceptsMessages: true, feedbackNotifications: false };
const profile = { ...settings, username: "reader", isVerified: true };
const envelope = (data: unknown) => ({ success: true, message: "Request successful.", data });

beforeEach(() => {
  send.mockReset();
  vi.stubGlobal("fetch", send);
});

afterEach(() => { vi.unstubAllGlobals(); });

it("reads a validated profile with same-origin cookies and no redirects or caching", async () => {
  send.mockResolvedValueOnce(Response.json(envelope(profile)));
  await expect(apiClient.profile()).resolves.toEqual(envelope(profile));
  expect(send).toHaveBeenCalledWith("/api/users/profile", expect.objectContaining({
    method: "GET", credentials: "same-origin", mode: "same-origin", redirect: "error",
    cache: "no-store", headers: { Accept: "application/json" }, body: undefined,
  }));
});

it("normalizes username and inbox pagination before dispatch", async () => {
  const cursor = "123." + id;
  const inbox = { messages: [], nextCursor: null };
  send.mockResolvedValueOnce(Response.json(envelope({ available: true })))
    .mockResolvedValueOnce(Response.json(envelope(inbox)));
  await apiClient.checkUsername(" Reader ");
  await expect(apiClient.inbox({ cursor, limit: "10" })).resolves.toEqual(envelope(inbox));
  expect(send.mock.calls.map(([url]) => url)).toEqual([
    "/api/users/check-username?username=reader", "/api/messages?limit=10&cursor=" + cursor,
  ]);
});

it("preserves null data for 201 and 202 JSON requests", async () => {
  const input = { username: "reader", content: "Hello!" };
  const email = { email: "reader@example.org" };
  send.mockResolvedValueOnce(Response.json(envelope(null), { status: 201 }))
    .mockResolvedValueOnce(Response.json(envelope(null), { status: 202 }));
  await expect(apiClient.sendMessage(input)).resolves.toEqual(envelope(null));
  await expect(apiClient.resendOtp(email)).resolves.toEqual(envelope(null));
  expect(send).toHaveBeenCalledTimes(2);
  for (const [url, payload] of [["/api/messages/send", input], ["/api/auth/resend-otp", email]] as const) {
    expect(send).toHaveBeenCalledWith(url, expect.objectContaining({
      method: "POST", mode: "same-origin", credentials: "same-origin", redirect: "error",
      headers: expect.objectContaining({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }));
  }
});

it("sends approved PATCH fields and no DELETE body", async () => {
  send.mockResolvedValueOnce(Response.json(envelope(settings)))
    .mockResolvedValueOnce(Response.json(envelope(null)))
    .mockResolvedValueOnce(Response.json(envelope(null)));
  await expect(apiClient.updateSettings({ acceptsMessages: true })).resolves.toEqual(envelope(settings));
  await apiClient.markRead(id);
  await expect(apiClient.deleteMessage(id)).resolves.toEqual(envelope(null));
  const path = "/api/messages/" + id;
  expect(send).toHaveBeenNthCalledWith(1, "/api/users/accept-messages",
    expect.objectContaining({ method: "PATCH", body: JSON.stringify({ acceptsMessages: true }) }));
  expect(send).toHaveBeenNthCalledWith(2, path,
    expect.objectContaining({ method: "PATCH", body: JSON.stringify({ isRead: true }) }));
  expect(send).toHaveBeenNthCalledWith(3, path, expect.objectContaining({ method: "DELETE", body: undefined }));
});

it.each([
  () => apiClient.markRead("../auth/session"),
  () => apiClient.deleteMessage("https://outside.invalid"),
  () => apiClient.checkUsername("//outside.invalid"),
  () => apiClient.inbox({ limit: "101" }),
  () => apiClient.updateSettings({}),
  () => apiClient.verifyOtp({ email: "reader@example.org", otp: "invalid" }),
])("rejects invalid input before dispatch %#", async invoke => {
  await expect(invoke()).rejects.toMatchObject({ status: 0, code: "INVALID_REQUEST" });
  expect(send).not.toHaveBeenCalled();
});

it.each([
  () => new Response(null, { status: 204 }),
  () => new Response("", { headers: { "Content-Type": "application/json" } }),
  () => new Response("{", { headers: { "Content-Type": "application/json" } }),
  () => new Response(JSON.stringify(envelope(profile)), { headers: { "Content-Type": "text/plain" } }),
  () => Response.json(envelope(profile), { status: 201 }),
  () => Response.json({ ...envelope(profile), success: false }),
  () => Response.json({ ...envelope(profile), message: "private detail" }),
  () => Response.json(envelope({ ...profile, privateField: "unexpected" })),
  () => Response.json(envelope(null)),
])("rejects invalid profile response %#", async makeResponse => {
  const response = makeResponse();
  send.mockResolvedValueOnce(response);
  await expect(apiClient.profile()).rejects.toMatchObject({ status: response.status, code: "INVALID_RESPONSE" });
});

it("preserves a backend 401 without exposing its message or retrying", async () => {
  send.mockResolvedValueOnce(Response.json({
    success: false, code: "UNAUTHORIZED", message: "private detail",
  }, { status: 401 }));
  await expect(apiClient.inbox()).rejects.toMatchObject({
    status: 401, code: "UNAUTHORIZED", message: "Authentication required.",
  });
  expect(send).toHaveBeenCalledTimes(1);
});

it("forwards cancellation to an outstanding read and discards the abort reason", async () => {
  const controller = new AbortController();
  send.mockImplementationOnce((_url, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("private detail")), { once: true });
  }));
  const pending = apiClient.profile(controller.signal);
  expect(send.mock.calls[0][1]?.signal).toBe(controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError", message: "Request cancelled." });
  expect(send).toHaveBeenCalledTimes(1);
});

it.each(["ai", "fallback"])("requests suggestions explicitly with {} and preserves %s results", async source => {
  const data = { source, questions: ["What makes you laugh?", "What do you enjoy?", "What inspires you?"] };
  send.mockResolvedValueOnce(Response.json(envelope(data)));
  expect(send).not.toHaveBeenCalled();
  await expect(apiClient.suggestMessages()).resolves.toEqual(envelope(data));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("/api/suggest-messages", expect.objectContaining({ method: "POST", body: "{}" }));
});

it("never retries a failed generation or exposes the network error", async () => {
  send.mockRejectedValueOnce(new Error("private detail"));
  await expect(apiClient.suggestMessages()).rejects.toMatchObject({
    status: 0, code: "NETWORK_ERROR", message: expect.not.stringContaining("private"),
  });
  expect(send).toHaveBeenCalledTimes(1);
});
