import "server-only";

import type { Types } from "mongoose";
import { getAuthSession } from "../lib/auth";
import { ApiError } from "./api-error";

export async function requireUserId(): Promise<string> {
  const session = await getAuthSession();
  const id = session?.user?.id;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/.test(id)) throw new ApiError("UNAUTHORIZED");
  return id;
}

// Use the owner from a database record, never an ID supplied as proof by a client.
export async function requireOwnership(ownerId: string | Types.ObjectId): Promise<string> {
  const userId = await requireUserId();
  if (userId !== ownerId.toString()) throw new ApiError("FORBIDDEN");
  return userId;
}
