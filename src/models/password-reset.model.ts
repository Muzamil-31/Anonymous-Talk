import "server-only";

import { model, models, Schema, type Types } from "mongoose";

interface PasswordResetRecord {
  _id: Types.ObjectId;
  tokenHash: string;
  sessionVersion: number;
  expiresAt: Date;
  resendAfter: Date;
}

// The user ID is the primary key, so issuing a replacement invalidates the old link.
const schema = new Schema<PasswordResetRecord>(
  {
    _id: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, select: false, unique: true },
    sessionVersion: { type: Number, required: true, min: 0 },
    expiresAt: { type: Date, required: true },
    resendAfter: { type: Date, required: true },
  },
  {
    collection: "password_resets",
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
    strict: "throw",
    toJSON: { useProjection: true },
    toObject: { useProjection: true },
  },
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordReset = models.PasswordReset
  ? model<PasswordResetRecord>("PasswordReset")
  : model<PasswordResetRecord>("PasswordReset", schema);
