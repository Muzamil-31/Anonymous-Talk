import { z } from "zod";

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/);
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const usernameQuerySchema = z.strictObject({ username: usernameSchema });
export const updateProfileSchema = z.strictObject({ username: usernameSchema });
export const messageSettingsSchema = z.strictObject({
  acceptsMessages: z.boolean(),
  feedbackNotifications: z.boolean(),
});
export const messageAcceptanceSchema = messageSettingsSchema.partial().refine(
  (settings) => settings.acceptsMessages !== undefined || settings.feedbackNotifications !== undefined,
);
export const profileSchema = messageSettingsSchema.extend({
  username: usernameSchema,
  isVerified: z.boolean(),
});
export const availabilitySchema = z.strictObject({ available: z.boolean() });
