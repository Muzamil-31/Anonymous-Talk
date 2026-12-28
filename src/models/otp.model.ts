import "server-only";

import { model, models, Schema, type Types } from "mongoose";
import { otpPolicy } from "../constants/auth";

interface VerificationChallenge {
  _id: Types.ObjectId;
  generation: string;
  codeHash: string;
  browserHash: string;
  attempts: number;
  expiresAt: Date;
  resendAfter: Date;
  purgeAt: Date;
}

// The user ID is the primary key: only one current challenge per account.
const schema = new Schema<VerificationChallenge>(
  {
    _id: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    generation: { type: String, required: true },
    codeHash: { type: String, required: true, select: false },
    browserHash: { type: String, required: true, select: false },
    attempts: { type: Number, required: true, min: 0, max: otpPolicy.maxAttempts },
    expiresAt: { type: Date, required: true },
    resendAfter: { type: Date, required: true },
    purgeAt: { type: Date, required: true },
  },
  {
    collection: "verification_challenges",
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
    strict: "throw",
    toJSON: { useProjection: true },
    toObject: { useProjection: true },
  },
);

schema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const VerificationOtp = models.VerificationOtp
  ? model<VerificationChallenge>("VerificationOtp")
  : model<VerificationChallenge>("VerificationOtp", schema);
