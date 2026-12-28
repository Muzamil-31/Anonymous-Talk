import "server-only";

import { model, models, Schema } from "mongoose";
import type { MessageRecord } from "../types/database";

const messageSchema = new Schema<MessageRecord>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
      validate: (value: unknown) => typeof value === "string" && value.length > 0,
      cast: false,
    },
    isRead: { type: Boolean, required: true, default: false },
  },
  {
    collection: "messages",
    timestamps: { createdAt: true, updatedAt: false },
    strict: "throw",
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
  },
);

messageSchema.index({ recipient: 1, createdAt: -1, _id: -1 });

export const Message = models.Message
  ? model<MessageRecord>("Message")
  : model<MessageRecord>("Message", messageSchema);
