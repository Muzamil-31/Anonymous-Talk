import { z } from "zod";
import { usernameSchema } from "./user.schema";

// The server resolves the public username to a recipient ObjectId.
export const sendMessageSchema = z.strictObject({
  username: usernameSchema,
  // Plain text only. Preserve line breaks and emoji, reject invisible-only posts.
  content: z.string().trim().min(1).max(1000)
    .refine((text) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text))
    .refine((text) => !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text.replace(/[\t\r\n]/g, ""))),
});

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const messageParamsSchema = z.strictObject({ messageId: objectId });
export const markReadSchema = z.strictObject({ isRead: z.literal(true) });

// Milliseconds plus the ObjectId break ties without looking up the previous row.
const cursorSchema = z.string().regex(/^\d{1,13}\.[a-f0-9]{24}$/);

export const messageQuerySchema = z.strictObject({
  cursor: cursorSchema.optional(),
  limit: z.string().regex(/^[1-9]\d{0,2}$/).transform(Number).pipe(z.int().max(100)).default(20),
});

export const inboxSchema = z.strictObject({
  messages: z.array(z.strictObject({
    id: objectId,
    content: z.string(),
    isRead: z.boolean(),
    createdAt: z.iso.datetime(),
  })),
  nextCursor: cursorSchema.nullable(),
});
