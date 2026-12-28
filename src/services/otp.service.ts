import "server-only";

import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import { getOtpSecret } from "../config/env";
import { otpPolicy } from "../constants/auth";
import { VerificationOtp } from "../models/otp.model";

export const registrationLifetimeSeconds = 24 * 60 * 60;

function digest(userId: Types.ObjectId, purpose: string, value: string) {
  return createHmac("sha256", getOtpSecret())
    .update(JSON.stringify([userId.toHexString(), purpose, value]))
    .digest("hex");
}

// Call inside the same transaction as registration. A concurrent write to
// this user's challenge forces MongoDB to retry against the latest state.
export async function issueOtp(
  userId: Types.ObjectId,
  browser: string,
  mode: "registration" | "resend",
  session: ClientSession,
) {
  const current = await VerificationOtp.findById(userId)
    .select("+browserHash +codeHash")
    .session(session);
  const now = Date.now();
  if (current && current.resendAfter.getTime() > now) return null;
  const browserHash = digest(userId, "browser", browser);
  // A restart from a different browser must wait out the active challenge.
  if (current && current.expiresAt.getTime() > now && current.browserHash !== browserHash) {
    return null;
  }
  if (mode === "resend" && (
    !current || current.purgeAt.getTime() <= now || current.browserHash !== browserHash
  )) return null;

  const generation = randomUUID();
  const range = 10 ** otpPolicy.digits;
  const digits = (value: number) => value.toString().padStart(otpPolicy.digits, "0");
  const initial = randomInt(range);
  let code = digits(initial);
  if (current && digest(userId, current.generation, code) === current.codeHash) {
    code = digits((initial + randomInt(1, range)) % range);
  }
  const challenge = {
    generation,
    browserHash,
    codeHash: digest(userId, generation, code),
    attempts: 0,
    expiresAt: new Date(now + otpPolicy.expiresInSeconds * 1000),
    resendAfter: new Date(now + otpPolicy.resendCooldownSeconds * 1000),
    purgeAt: new Date(now + registrationLifetimeSeconds * 1000),
  };
  await VerificationOtp.updateOne(
    { _id: userId },
    { $set: challenge },
    { session, upsert: true, runValidators: true },
  );
  return { code, generation };
}

export async function consumeOtp(
  userId: Types.ObjectId,
  browser: string,
  code: string,
  session: ClientSession,
): Promise<boolean> {
  const filter = {
    _id: userId,
    browserHash: digest(userId, "browser", browser),
    expiresAt: { $gt: new Date() },
    attempts: { $lt: otpPolicy.maxAttempts },
  };
  const current = await VerificationOtp.findOne(filter).select("+codeHash").session(session);
  if (!current) return false;
  const match = { ...filter, generation: current.generation, expiresAt: { $gt: new Date() } };
  const candidate = digest(userId, current.generation, code);
  if (!timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(current.codeHash, "hex"))) {
    await VerificationOtp.updateOne(match, { $inc: { attempts: 1 } }, { session });
    // Return normally so the transaction commits this failed attempt.
    return false;
  }
  const result = await VerificationOtp.deleteOne(match, { session });
  return result.deletedCount === 1;
}
