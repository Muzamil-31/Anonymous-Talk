import "server-only";

import { randomBytes } from "node:crypto";
import type { z } from "zod";
import { connectDatabase } from "../lib/db";
import { enforceLimit } from "../lib/rate-limit";
import { User } from "../models/user.model";
import { signInSchema, type signUpSchema, type verifyOtpSchema } from "../schemas/auth.schema";
import { ApiError } from "../utils/api-error";
import { scheduleEmail, sendVerificationEmail, sendWelcomeEmail } from "./email.service";
import { consumeOtp, issueOtp, registrationLifetimeSeconds } from "./otp.service";
import { hashPassword, verifyPassword } from "./password.service";

// Use the registration cost even when no matching account exists.
const dummyHash = "$2b$12$" + ".".repeat(53);

export async function authenticateCredentials(input: unknown) {
  await enforceLimit({ scope: "login", maximum: 60, seconds: 60 });
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return null;

  const { email, password } = parsed.data;
  await enforceLimit({ scope: "login", subject: email, maximum: 5, seconds: 900 });
  await connectDatabase();
  const user = await User.findOne({ email }).select("_id isVerified sessionVersion +passwordHash");
  const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!matches || !user?.passwordHash || !user.isVerified) return null;
  return { id: user._id.toHexString(), sessionVersion: user.sessionVersion };
}

export async function isVerifiedAccount(id: string, version: number): Promise<boolean> {
  if (!/^[a-f0-9]{24}$/.test(id)) return false;
  await connectDatabase();
  const account = await User.findOne({ _id: id, isVerified: true }).select("sessionVersion");
  return account?.sessionVersion === version;
}

const production = process.env.NODE_ENV === "production";
export const registrationCookie = {
  name: production ? "__Host-registration" : "registration",
  secure: production,
  httpOnly: true,
  sameSite: "strict",
  path: "/",
  maxAge: registrationLifetimeSeconds,
} as const;

export function registrationBrowser(value: string | undefined) {
  return value && /^[a-f0-9]{64}$/.test(value) ? value : randomBytes(32).toString("hex");
}

type IssuedCode = Awaited<ReturnType<typeof issueOtp>>;

function scheduleVerification(email: string, issued: IssuedCode) {
  if (!issued) return;
  // Side effects belong outside retryable transactions. A failed delivery
  // leaves a pending account eligible for a fresh code after the cooldown.
  scheduleEmail(async () => {
    const accepted = await sendVerificationEmail(email, issued.code, issued.generation);
    if (!accepted) console.warn("Verification email delivery failed.");
  });
}

export async function registerUser(
  { username, email, password }: z.infer<typeof signUpSchema>,
  browser: string,
) {
  const db = await connectDatabase();
  // Keep the expensive work out of the transaction and common to duplicate requests.
  const passwordHash = await hashPassword(password);
  try {
    const issued = await db.transaction(async (session) => {
      const existing = await User.findOne({ email }).session(session);
      if (existing?.isVerified) return null;
      const owner = await User.exists({ username }).session(session);
      if (owner && (!existing || !owner._id.equals(existing._id))) return null;

      const user = existing ?? new User({ email });
      const challenge = await issueOtp(user._id, browser, "registration", session);
      if (!challenge) return null;

      // Restarting an unfinished registration replaces the credentials and
      // browser binding together. A verified account is never overwritten.
      user.username = username;
      user.passwordHash = passwordHash;
      await user.save({ session });
      return challenge;
    });
    scheduleVerification(email, issued);
  } catch (error) {
    // Unique-index races must look like any other unavailable registration.
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return;
    throw new ApiError("UNAVAILABLE");
  }
}

export async function resendVerification(email: string, browser: string) {
  const db = await connectDatabase();
  const issued = await db.transaction(async (session) => {
    const user = await User.exists({ email, isVerified: false }).session(session);
    if (!user) return null;
    return issueOtp(user._id, browser, "resend", session);
  });
  scheduleVerification(email, issued);
}

export async function verifyRegistration(
  { email, otp }: z.infer<typeof verifyOtpSchema>,
  browser: string,
) {
  const db = await connectDatabase();
  const verifiedId = await db.transaction(async (session) => {
    const user = await User.exists({ email, isVerified: false }).session(session);
    if (!user || !(await consumeOtp(user._id, browser, otp, session))) return null;
    const result = await User.updateOne(
      { _id: user._id, isVerified: false },
      { $set: { isVerified: true } },
      { session },
    );
    if (result.modifiedCount !== 1) throw new ApiError("UNAVAILABLE");
    return user._id.toHexString();
  });

  if (!verifiedId) throw new ApiError("INVALID_VERIFICATION");
  scheduleEmail(async () => {
    const accepted = await sendWelcomeEmail(email, verifiedId);
    if (!accepted) console.warn("Welcome email delivery failed.");
  });
}
