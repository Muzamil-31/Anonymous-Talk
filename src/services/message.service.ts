import "server-only";

import { Types } from "mongoose";
import { after } from "next/server";
import type { z } from "zod";
import { connectDatabase } from "../lib/db";
import { Message } from "../models/message.model";
import { User } from "../models/user.model";
import type { messageQuerySchema, sendMessageSchema } from "../schemas/message.schema";
import { ApiError } from "../utils/api-error";
import { requireUserId } from "../utils/authorization";
import { sendFeedbackNotification } from "./email.service";

async function notifyRecipient(recipient: Types.ObjectId, messageId: string) {
  try {
    const user = await User.findOne({
      _id: recipient,
      isVerified: true,
      feedbackNotifications: true,
    }).select("email");
    if (user && !(await sendFeedbackNotification(user.email, messageId))) {
      console.warn("Feedback notification delivery failed.");
    }
  } catch {
    console.warn("Feedback notification unavailable.");
  }
}

export async function submitMessage({ username, content }: z.infer<typeof sendMessageSchema>) {
  const db = await connectDatabase();
  const notification = await db.transaction(async (session) => {
    // A real write on the settings document makes a concurrent opt-out
    // conflict with this transaction. A snapshot read alone would not.
    const recipient = await User.findOneAndUpdate(
      { username, isVerified: true, acceptsMessages: true },
      { $inc: { __v: 1 } },
      { session, timestamps: false, returnDocument: "after" },
    ).select("_id feedbackNotifications");
    if (!recipient) throw new ApiError("NOT_FOUND");

    const message = new Message({ recipient: recipient._id, content });
    await message.save({ session });
    return recipient.feedbackNotifications === true
      ? { recipient: recipient._id, messageId: message._id.toHexString() }
      : null;
  });

  if (notification) {
    try {
      after(() => notifyRecipient(notification.recipient, notification.messageId));
    } catch {
      // Scheduling is best effort. The message is already committed.
      console.warn("Feedback notification could not be scheduled.");
    }
  }
}

export async function getInbox({ cursor, limit }: z.infer<typeof messageQuerySchema>) {
  const recipient = await requireUserId();
  await connectDatabase();
  const query = Message.find({ recipient });
  if (cursor) {
    const [milliseconds, id] = cursor.split(".");
    const createdAt = new Date(Number(milliseconds));
    query.or([
      { createdAt: { $lt: createdAt } },
      { createdAt, _id: { $lt: new Types.ObjectId(id) } },
    ]);
  }
  const rows = await query.select("_id content isRead createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    messages: page.map((row) => ({
      id: row._id.toHexString(),
      content: row.content,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: last && rows.length > limit
      ? last.createdAt.getTime() + "." + last._id.toHexString()
      : null,
  };
}

export async function markMessageRead(messageId: string) {
  const recipient = await requireUserId();
  await connectDatabase();
  const result = await Message.updateOne(
    { _id: messageId, recipient },
    { $set: { isRead: true } },
    { runValidators: true },
  );
  if (!result.matchedCount) throw new ApiError("NOT_FOUND");
}

export async function deleteMessage(messageId: string) {
  const recipient = await requireUserId();
  await connectDatabase();
  const result = await Message.deleteOne({ _id: messageId, recipient });
  if (!result.deletedCount) throw new ApiError("NOT_FOUND");
}
