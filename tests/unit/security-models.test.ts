import { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import { VerificationOtp } from "@/models/otp.model";
import { PasswordReset } from "@/models/password-reset.model";
import { RateLimit } from "@/models/rate-limit.model";

vi.mock("server-only", () => ({}));

it("declares TTL cleanup and unique reset digests without automatic index provisioning", () => {
  for (const [schema, field] of [
    [VerificationOtp.schema, "purgeAt"],
    [PasswordReset.schema, "expiresAt"],
    [RateLimit.schema, "expiresAt"],
  ] as const) {
    expect(schema.options.autoIndex).toBe(false);
    expect(schema.options.autoCreate).toBe(false);
    expect(schema.indexes()).toContainEqual([{ [field]: 1 }, expect.objectContaining({ expireAfterSeconds: 0 })]);
  }
  expect(PasswordReset.schema.indexes()).toContainEqual([{ tokenHash: 1 }, expect.objectContaining({ unique: true })]);
});

it("excludes challenge digests from default serialization and enforces the attempt ceiling", async () => {
  const expiresAt = new Date(Date.now() + 300000);
  const _id = new Types.ObjectId();
  const otp = new VerificationOtp({
    _id, generation: "test", codeHash: "digest", browserHash: "binding", attempts: 5,
    expiresAt, resendAfter: new Date(), purgeAt: expiresAt,
  });
  const reset = new PasswordReset({ _id, tokenHash: "digest", expiresAt, resendAfter: new Date(), sessionVersion: 0 });
  await otp.validate();
  await reset.validate();
  expect(otp.toJSON()).not.toHaveProperty("codeHash");
  expect(otp.toObject()).not.toHaveProperty("browserHash");
  expect(reset.toJSON()).not.toHaveProperty("tokenHash");
  otp.attempts = 6;
  await expect(otp.validate()).rejects.toThrow();
  reset.sessionVersion = -1;
  await expect(reset.validate()).rejects.toThrow();
});

it("rejects negative rate-limit counts", async () => {
  const bucket = new RateLimit({ _id: "digest", count: -1, expiresAt: new Date() });
  await expect(bucket.validate()).rejects.toThrow();
});
