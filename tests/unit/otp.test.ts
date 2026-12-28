import { Types, type ClientSession } from "mongoose";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { issueOtp, consumeOtp } from "@/services/otp.service";

const store = vi.hoisted(() => ({
  findById: vi.fn(), findOne: vi.fn(), updateOne: vi.fn(), deleteOne: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/models/otp.model", () => ({ VerificationOtp: store }));

const id = new Types.ObjectId();
const session = {} as ClientSession;
const browser = "a".repeat(64);
type Challenge = {
  browserHash: string; generation: string; codeHash: string; expiresAt: Date;
  attempts: number; resendAfter: Date;
};
type Filter = {
  _id: Types.ObjectId; browserHash: string; attempts: { $lt: number };
  expiresAt: { $gt: Date }; generation?: string;
};
let row: Challenge | undefined;

function matches(filter: Filter) {
  return row && filter._id.equals(id) && row.browserHash === filter.browserHash &&
    row.attempts < filter.attempts.$lt && row.expiresAt > filter.expiresAt.$gt &&
    (!filter.generation || row.generation === filter.generation);
}

beforeEach(() => {
  vi.stubEnv("OTP_SECRET", "o".repeat(32));
  vi.stubEnv("AUTH_SECRET", "a".repeat(32));
  vi.useFakeTimers();
  row = undefined;
  const query = (value?: Challenge) => ({ select: () => ({ session: async () => value }) });
  store.findById.mockImplementation(() => query(row));
  store.findOne.mockImplementation(filter => query(matches(filter) ? row : undefined));
  store.updateOne.mockImplementation((filter, update) => {
    if (update.$set) row = { ...update.$set };
    else if (row && matches(filter)) row.attempts += update.$inc.attempts;
  });
  store.deleteOne.mockImplementation(filter => {
    if (!matches(filter)) return { deletedCount: 0 };
    row = undefined;
    return { deletedCount: 1 };
  });
});
afterEach(() => { vi.useRealTimers(); });

async function issue() {
  const issued = await issueOtp(id, browser, "registration", session);
  if (!issued) throw new Error("Expected a challenge");
  return issued.code;
}

it("stores keyed hashes, expires at five minutes and binds the browser", async () => {
  const code = await issue();
  expect(/^\d{6}$/.test(code)).toBe(true);
  expect(row?.codeHash).toMatch(/^[a-f0-9]{64}$/);
  expect(row?.browserHash).not.toBe(browser);
  expect(row).not.toHaveProperty("code");
  expect(await consumeOtp(id, "other", code, session)).toBe(false);
  expect(row?.attempts).toBe(0);
  vi.advanceTimersByTime(300000);
  expect(await consumeOtp(id, browser, code, session)).toBe(false);
});

it("enforces cooldown, prevents takeover and replaces the previous challenge", async () => {
  const code = await issue();
  vi.advanceTimersByTime(59999);
  expect(await issueOtp(id, browser, "resend", session)).toBeNull();
  vi.advanceTimersByTime(1);
  expect(await issueOtp(id, "other", "registration", session)).toBeNull();
  expect(await issueOtp(id, "other", "resend", session)).toBeNull();
  const replacement = await issueOtp(id, browser, "resend", session);
  if (!replacement) throw new Error("Resend failed");
  expect(await consumeOtp(id, browser, code, session)).toBe(false);
  expect(await consumeOtp(id, browser, replacement.code, session)).toBe(true);
});

it("locks after five failed attempts", async () => {
  const code = await issue();
  const wrong = code === "000000" ? "111111" : "000000";
  for (let n = 0; n < 6; n++) expect(await consumeOtp(id, browser, wrong, session)).toBe(false);
  expect(row?.attempts).toBe(5);
  expect(await consumeOtp(id, browser, code, session)).toBe(false);
});

it("allows one competing consumption and rejects replay", async () => {
  const code = await issue();
  const consume = () => consumeOtp(id, browser, code, session);
  const results = await Promise.all([consume(), consume()]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await consume()).toBe(false);
  expect(store.deleteOne).toHaveBeenCalledWith(expect.objectContaining({
    generation: expect.any(String), attempts: { $lt: 5 },
  }), { session });
});
