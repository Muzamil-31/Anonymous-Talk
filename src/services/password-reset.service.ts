import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import type { z } from "zod";
import { getAppUrl } from "../config/env";
import { connectDatabase } from "../lib/db";
import { enforceLimit } from "../lib/rate-limit";
import { PasswordReset } from "../models/password-reset.model";
import { User } from "../models/user.model";
import type { resetPasswordSchema } from "../schemas/auth.schema";
import { ApiError } from "../utils/api-error";
import { scheduleEmail, sendPasswordChangedEmail, sendPasswordResetEmail } from "./email.service";
import { hashReplacementPassword } from "./password.service";

const lifetimeMinutes = 15;
const cooldownMs = 60_000;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issueReset(email: string, origin: string) {
  const db = await connectDatabase();
  const token = randomBytes(32).toString("hex");
  const tokenHash = digest(token);

  const issued = await db.transaction(async (session) => {
    const user = await User.findOne({ email, isVerified: true })
      .select("sessionVersion")
      .session(session);
    if (!user) return false;

    const previous = await PasswordReset.findById(user._id).select("resendAfter").session(session);
    const now = Date.now();
    if (previous && previous.resendAfter.getTime() > now) return false;

    await PasswordReset.updateOne(
      { _id: user._id },
      {
        $set: {
          tokenHash,
          sessionVersion: user.sessionVersion,
          expiresAt: new Date(now + lifetimeMinutes * 60_000),
          resendAfter: new Date(now + cooldownMs),
        },
      },
      { session, upsert: true, runValidators: true },
    );
    return true;
  });
  if (!issued) return;

  // The fragment stays out of the initial page request and access logs.
  const link = new URL("/reset-password", origin);
  link.hash = "token=" + token;
  const sent = await sendPasswordResetEmail(email, link.href, lifetimeMinutes, randomUUID());
  if (!sent) console.warn("Password reset email delivery failed.");
}

export async function requestPasswordReset(email: string) {
  await enforceLimit({ scope: "forgot-password", maximum: 30, seconds: 60 });
  await enforceLimit({ scope: "forgot-password", subject: email, maximum: 5, seconds: 900 });
  const origin = getAppUrl();
  if (process.env.NODE_ENV === "production" && !origin.startsWith("https://")) {
    throw new ApiError("UNAVAILABLE");
  }

  // Keep account existence and delivery latency out of the public response.
  after(async () => {
    try {
      await issueReset(email, origin);
    } catch {
      console.warn("Password reset request could not be processed.");
    }
  });
}

export async function resetPassword({ token, newPassword }: z.infer<typeof resetPasswordSchema>) {
  await enforceLimit({ scope: "reset-password", maximum: 60, seconds: 60 });
  const tokenHash = digest(token);
  await enforceLimit({ scope: "reset-password", subject: tokenHash, maximum: 5, seconds: 900 });

  const db = await connectDatabase();
  const challenge = await PasswordReset.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
  if (!challenge) throw new ApiError("INVALID_RESET");

  const account = await User.findOne({ _id: challenge._id, isVerified: true })
    .select("email sessionVersion +passwordHash");
  if (!account?.passwordHash || account.sessionVersion !== challenge.sessionVersion) {
    throw new ApiError("INVALID_RESET");
  }

  // Keep bcrypt outside the transaction. Recheck the exact challenge and
  // account revision inside it, including on automatic transaction retries.
  const passwordHash = await hashReplacementPassword(newPassword, account.passwordHash);
  await db.transaction(async (session) => {
    const consumed = await PasswordReset.deleteOne({
      _id: account._id,
      tokenHash,
      sessionVersion: challenge.sessionVersion,
      expiresAt: { $gt: new Date() },
    }, { session });
    if (consumed.deletedCount !== 1) throw new ApiError("INVALID_RESET");

    // Accounts created before session versioning may have no persisted field.
    const version = challenge.sessionVersion;
    const updated = await User.updateOne(
      {
        _id: account._id,
        email: account.email,
        isVerified: true,
        ...(version === 0
          ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] }
          : { sessionVersion: version }),
      },
      { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
      { session, runValidators: true },
    );
    if (updated.modifiedCount !== 1) throw new ApiError("INVALID_RESET");
  });

  // A notification failure must never roll back a committed password change.
  scheduleEmail(async () => {
    const sent = await sendPasswordChangedEmail(account.email, randomUUID());
    if (!sent) console.warn("Password change notification delivery failed.");
  });
}
