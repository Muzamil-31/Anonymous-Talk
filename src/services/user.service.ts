import "server-only";

import type { z } from "zod";
import { connectDatabase } from "../lib/db";
import { User } from "../models/user.model";
import type { messageAcceptanceSchema } from "../schemas/user.schema";
import { ApiError } from "../utils/api-error";
import { requireUserId } from "../utils/authorization";

export async function isUsernameAvailable(username: string) {
  await connectDatabase();
  return !(await User.exists({ username }));
}

function settings(user: { acceptsMessages: boolean; feedbackNotifications: boolean }) {
  return {
    acceptsMessages: user.acceptsMessages,
    feedbackNotifications: user.feedbackNotifications === true,
  };
}

export async function getOwnProfile() {
  const userId = await requireUserId();
  await connectDatabase();
  const user = await User.findOne({ _id: userId, isVerified: true })
    .select("username isVerified acceptsMessages feedbackNotifications");
  if (!user) throw new ApiError("UNAUTHORIZED");
  return { username: user.username, isVerified: user.isVerified, ...settings(user) };
}

export async function getMessageSettings() {
  return settings(await getOwnProfile());
}

export async function updateMessageSettings(input: z.infer<typeof messageAcceptanceSchema>) {
  const userId = await requireUserId();
  await connectDatabase();
  const changes: z.infer<typeof messageAcceptanceSchema> = {};
  if (input.acceptsMessages !== undefined) changes.acceptsMessages = input.acceptsMessages;
  if (input.feedbackNotifications !== undefined) changes.feedbackNotifications = input.feedbackNotifications;
  const user = await User.findOneAndUpdate(
    { _id: userId, isVerified: true },
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  ).select("acceptsMessages feedbackNotifications");
  if (!user) throw new ApiError("UNAUTHORIZED");
  return settings(user);
}
