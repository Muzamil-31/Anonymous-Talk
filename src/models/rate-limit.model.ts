import "server-only";

import { model, models, Schema } from "mongoose";

interface Bucket {
  _id: string;
  count: number;
  expiresAt: Date;
}

const schema = new Schema<Bucket>(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true, min: 0 },
    expiresAt: { type: Date, required: true },
  },
  {
    collection: "rate_limits",
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
    strict: "throw",
  },
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = models.RateLimit
  ? model<Bucket>("RateLimit")
  : model<Bucket>("RateLimit", schema);
