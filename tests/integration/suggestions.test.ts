import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/suggest-messages/route";
import { suggestQuestions } from "@/services/ai.service";
import { enforceLimit, visitorBucket } from "@/lib/rate-limit";
import { suggestionPrompt } from "@/constants/prompts";
import { fallbackQuestions } from "@/constants/fallback-questions";
import { questionListSchema } from "@/schemas/ai.schema";

const mocks = vi.hoisted(() => ({ create: vi.fn(), options: vi.fn(), increment: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("openai", () => ({
  default: class {
    constructor(options: unknown) { mocks.options(options); }
    responses = { create: mocks.create };
  },
}));
vi.mock("@/lib/db", () => ({
  connectDatabase: async () => ({ transaction: (run: (session: object) => unknown) => run({}) }),
}));
vi.mock("@/models/rate-limit.model", () => ({ RateLimit: { findOneAndUpdate: mocks.increment } }));

const model = "nvidia/nemotron-3.5-super-vl:free";
const origin = "https://talk.invalid";
const output = {
  memory: { opening: "What did you enjoy about", topic: "a favourite trip" },
  curiosity: { opening: "What interests you most about", topic: "music" },
  appreciation: { opening: "What do you value most in", topic: "a good friend" },
};
const fallback = { source: "fallback", questions: fallbackQuestions };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T01:00:00Z"));
  vi.stubEnv("APP_URL", origin);
  vi.stubEnv("AI_PROVIDER", "openrouter");
  vi.stubEnv("AI_MODEL", model);
  vi.stubEnv("OPENROUTER_API_KEY", "synthetic");
  vi.stubEnv("AUTH_SECRET", "a".repeat(32));
  vi.stubEnv("OTP_SECRET", "o".repeat(32));
  vi.stubEnv("VERCEL", "1");
  const counts = new Map<string, number>();
  mocks.increment.mockImplementation(({ _id }, { $inc }) => {
    const count = (counts.get(_id) ?? 0) + $inc.count;
    counts.set(_id, count);
    return { count };
  });
  mocks.create.mockResolvedValue({ status: "completed", output_text: JSON.stringify(output) });
});
afterEach(() => { vi.useRealTimers(); });

function request(body = "{}") {
  return new NextRequest(origin + "/api/suggest-messages", {
    method: "POST", body,
    headers: { origin, "content-type": "application/json", "x-vercel-forwarded-for": "192.0.2.7" },
  });
}

it.each([model, "openrouter/free", ""])("uses only constrained free requests for %s", async selected => {
  vi.stubEnv("AI_MODEL", selected);
  const response = await POST(request());
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data.source).toBe("ai");
  expect(data.questions).toHaveLength(3);
  expect(new Set(data.questions).size).toBe(3);
  expect(questionListSchema.safeParse(data.questions).success).toBe(true);
  expect(mocks.options).toHaveBeenCalledWith(expect.objectContaining({
    baseURL: "https://openrouter.ai/api/v1", timeout: 30000, maxRetries: 0,
    fetchOptions: { redirect: "error" },
  }));
  const body = mocks.create.mock.calls[0][0];
  expect(body).toEqual({
    model: selected || "openrouter/free", input: suggestionPrompt, store: false,
    reasoning: { effort: "none" },
    text: { format: expect.objectContaining({ type: "json_schema", strict: true }) },
    provider: { allow_fallbacks: false, require_parameters: true,
      max_price: { prompt: 0, completion: 0, request: 0 } },
    max_output_tokens: 1024,
  });
  expect(JSON.stringify(mocks.increment.mock.calls)).not.toContain("192.0.2.7");
});

it.each(["nvidia/nemotron-3.5-super-vl", "unknown:free", "openrouter/auto"])(
  "refuses unapproved routing %s", async value => {
    vi.stubEnv("AI_MODEL", value);
    expect(await suggestQuestions("visitor")).toEqual(fallback);
    expect(mocks.options).not.toHaveBeenCalled();
  });

it("blocks user prompts and untrusted forwarded addresses", async () => {
  expect((await POST(request('{"prompt":"private"}'))).status).toBe(422);
  vi.stubEnv("VERCEL", undefined);
  expect(visitorBucket(request())).toBe("shared");
  expect(mocks.create).not.toHaveBeenCalled();
});

it("uses local fallback on invalid output, timeout or unavailable counters", async () => {
  mocks.create.mockResolvedValueOnce({ status: "completed", output_text: '{"memory":"unsafe"}' })
    .mockRejectedValueOnce(new Error("timeout"));
  expect(await suggestQuestions("one")).toEqual(fallback);
  expect(await suggestQuestions("one")).toEqual(fallback);
  mocks.increment.mockRejectedValueOnce(new Error("offline"));
  expect(await suggestQuestions("two")).toEqual(fallback);
  expect(mocks.create).toHaveBeenCalledTimes(2);
});

it("admits exactly the configured number of concurrent increments", async () => {
  const calls = Array.from({ length: 10 }, () => enforceLimit({ scope: "test", maximum: 3, seconds: 60 }));
  const results = await Promise.allSettled(calls);
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(3);
  expect(mocks.increment).toHaveBeenCalledWith({ _id: expect.stringMatching(/^[a-f0-9]{64}$/) },
    expect.objectContaining({ $inc: { count: 1 } }), expect.objectContaining({ upsert: true, returnDocument: "after" }));
});

it.each([model, "openrouter/free"])("stops at three calls per visitor each minute for %s", async selected => {
  vi.stubEnv("AI_MODEL", selected);
  const responses = await Promise.all(Array.from({ length: 6 }, () => POST(request())));
  const results = await Promise.all(responses.map(response => response.json()));
  expect(results.filter(result => result.data.source === "ai")).toHaveLength(3);
  expect(results.filter(result => result.data.source === "fallback")).toHaveLength(3);
  vi.advanceTimersByTime(59999);
  expect((await (await POST(request())).json()).data).toEqual(fallback);
  expect(mocks.create).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(1);
  expect((await (await POST(request())).json()).data.source).toBe("ai");
});

it("shares the ten-per-minute budget across visitors and both models", async () => {
  for (let i = 0; i < 10; i++) {
    vi.stubEnv("AI_MODEL", i % 2 ? model : "openrouter/free");
    expect((await suggestQuestions(String(i))).source).toBe("ai");
  }
  expect(await suggestQuestions("new")).toEqual(fallback);
  expect(mocks.create).toHaveBeenCalledTimes(10);
  vi.advanceTimersByTime(60000);
  expect((await suggestQuestions("new")).source).toBe("ai");
});

it("counts failed calls toward the daily visitor limit without retrying or switching models", async () => {
  for (let i = 0; i < 5; i++) {
    mocks.create.mockRejectedValueOnce(new Error("provider unavailable"));
    expect(await suggestQuestions("visitor")).toEqual(fallback);
    vi.advanceTimersByTime(60000);
  }
  expect(await suggestQuestions("visitor")).toEqual(fallback);
  expect(mocks.create.mock.calls.map(([body]) => body.model)).toEqual(Array(5).fill(model));
});

it("accepts 15 words and rejects longer questions or invalid question marks", () => {
  const limit = "What is one thing you would like to learn about the world around you today?";
  const valid = [limit, "What interests you most about music?", "What do you value most in a good friend?"];
  expect(questionListSchema.safeParse(valid).success).toBe(true);
  for (const invalid of [limit.replace("today?", "starting today?"), limit.slice(0, -1), limit + "?"]) {
    expect(questionListSchema.safeParse([invalid, ...valid.slice(1)]).success).toBe(false);
  }
});

it.each([model, "openrouter/free"])("uses local questions for invalid provider responses from %s", async selected => {
  vi.stubEnv("AI_MODEL", selected);
  // Valid JSON must never override an unsuccessful provider status.
  const outputText = JSON.stringify(output);
  const responses = [
    { status: "incomplete", output_text: outputText },
    { status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output_text: outputText },
    { status: "failed", output_text: outputText },
    { status: "completed", output_text: "{" },
  ];
  for (const response of responses) {
    // Space requests so the visitor limit cannot mask a provider failure.
    vi.advanceTimersByTime(60_000);
    mocks.create.mockResolvedValueOnce(response);
    const result = await POST(request());
    expect(result.status).toBe(200);
    expect((await result.json()).data).toEqual(fallback);
  }
  expect(mocks.create).toHaveBeenCalledTimes(responses.length);
});

it("limits daily calls to five per visitor and forty globally, resetting at UTC midnight", async () => {
  for (let i = 0; i < 40; i++) {
    expect((await suggestQuestions(String(i % 8))).source).toBe("ai");
    vi.advanceTimersByTime(61000);
    if (i === 32) expect(await suggestQuestions("0")).toEqual(fallback);
  }
  expect(await suggestQuestions("new")).toEqual(fallback);
  expect(mocks.create).toHaveBeenCalledTimes(40);
  vi.setSystemTime(new Date("2026-01-01T23:59:59.999Z"));
  expect(await suggestQuestions("another")).toEqual(fallback);
  expect(mocks.create).toHaveBeenCalledTimes(40);
  vi.advanceTimersByTime(1);
  expect((await suggestQuestions("0")).source).toBe("ai");
});
