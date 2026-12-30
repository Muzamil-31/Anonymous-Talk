import { z } from "zod";
import { messageQuerySchema } from "@/schemas/message.schema";
import { validated } from "./api-error";

export type InboxPage = z.input<typeof messageQuerySchema>;

// Use session.user.id only. Never spread a session or form object into a key.
const accountId = z.string().regex(/^[a-f0-9]{24}$/);
const account = (userId: string) => ["account", validated(accountId, userId)] as const;
const inbox = (userId: string) => [...account(userId), "messages"] as const;

export const queryKeys = {
  account,
  profile: (userId: string) => [...account(userId), "profile"] as const,
  settings: (userId: string) => [...account(userId), "message-settings"] as const,
  inbox,
  inboxPage(userId: string, page: InboxPage = {}) {
    const { cursor, limit } = validated(messageQuerySchema, page);
    return [...inbox(userId), { cursor: cursor ?? null, limit }] as const;
  },
};
