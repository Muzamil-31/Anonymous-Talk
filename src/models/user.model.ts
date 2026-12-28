import "server-only";

import { model, models, Schema } from "mongoose";
import { z } from "zod";
import type { UserRecord } from "../types/database";

const mailbox = z.email();
function redactUser(_document: unknown, output: Record<string, unknown>) {
  delete output.passwordHash;
  delete output.email;
  delete output.sessionVersion;
}

const userSchema = new Schema<UserRecord>(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9_]{3,30}$/,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      validate: (value: string) => mailbox.safeParse(value).success,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      match: /^\$2[aby]\$(?:0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/,
    },
    sessionVersion: { type: Number, required: true, default: 0, min: 0 },
    isVerified: { type: Boolean, required: true, default: false },
    acceptsMessages: { type: Boolean, required: true, default: false },
    feedbackNotifications: { type: Boolean, required: true, default: false },
  },
  {
    collection: "users",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
    strict: "throw",
    toJSON: { transform: redactUser, versionKey: false },
    toObject: { transform: redactUser, versionKey: false },
  },
);

export const User = models.User
  ? model<UserRecord>("User")
  : model<UserRecord>("User", userSchema);
