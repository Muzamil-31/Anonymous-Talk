import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { ClientSession } from "mongoose";
import { getAuthSecret } from "../config/env";
import { RateLimit } from "../models/rate-limit.model";
import { ApiError } from "../utils/api-error";
import { connectDatabase } from "./db";

export function visitorBucket(request: Request): string {
  // Only trust the deployment edge. The shared limiter HMACs this value
  // before storage. Unknown origins share a single conservative allowance.
  const address = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.trim()
    : undefined;
  if (!address) return "shared";
  if (isIP(address) === 4) return address;
  if (isIP(address) === 6 && !address.includes("%")) {
    return new URL("http://[" + address + "]").hostname;
  }
  return "shared";
}

export async function limitVisitor(request: Request, scope: string, maximum: number) {
  const subject = visitorBucket(request);
  // Outside trusted ingress, leave existing global and target limits in place.
  if (subject === "shared") return;
  await enforceLimit({ scope: "visitor:" + scope, subject, maximum, seconds: 60 });
}

interface Limit {
  scope: string;
  subject?: string;
  maximum: number;
  seconds: number;
}

// A fixed UTC window is part of the key. TTL cleanup can safely run late.
export async function enforceLimit({ scope, subject, maximum, seconds }: Limit) {
  await connectDatabase();
  await increment({ scope, subject, maximum, seconds }, Date.now());
}

// Reserve both daily budgets together, including under concurrent dispatches.
export async function reserveDailyQuota(scope: string, subject: string, perVisitor: number, global: number) {
  const db = await connectDatabase();
  await db.transaction(async (session) => {
    const now = Date.now();
    await increment({ scope, subject, maximum: perVisitor, seconds: 86400 }, now, session);
    await increment({ scope, maximum: global, seconds: 86400 }, now, session);
  }, { writeConcern: { w: "majority" } });
}

async function increment({ scope, subject, maximum, seconds }: Limit, now: number, session?: ClientSession) {
  const duration = seconds * 1000;
  const window = Math.floor(now / duration);
  const id = createHmac("sha256", getAuthSecret())
    .update(JSON.stringify(["rate-limit", scope, subject, seconds, window]))
    .digest("hex");

  const bucket = await RateLimit.findOneAndUpdate(
    { _id: id },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((window + 1) * duration) },
    },
    { upsert: true, returnDocument: "after", session },
  );
  if (!bucket) throw new ApiError("UNAVAILABLE");
  if (bucket.count > maximum) throw new ApiError("RATE_LIMITED");
}

const authLimits = {
  "sign-up": { global: 30, perEmail: 5, seconds: 900 },
  "verify-otp": { global: 120, perEmail: 15, seconds: 900 },
  "resend-otp": { global: 30, perEmail: 5, seconds: 900 },
} as const;

export async function limitAuthRequest(action: keyof typeof authLimits, email: string) {
  const policy = authLimits[action];
  await enforceLimit({ scope: action, maximum: policy.global, seconds: 60 });
  await enforceLimit({
    scope: action,
    subject: email,
    maximum: policy.perEmail,
    seconds: policy.seconds,
  });
}
