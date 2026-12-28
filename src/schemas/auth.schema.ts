import { z } from "zod";
import { otpPolicy } from "../constants/auth";
import { emailSchema, usernameSchema } from "./user.schema";

// bcrypt limits the UTF-8 byte length. Never trim or silently truncate a password.
const password = z.string().min(1).max(72).refine(
  (value) => !/\p{Cs}/u.test(value) && new TextEncoder().encode(value).length <= 72,
);
const newPassword = password.refine(
  (value) => Array.from(value).length >= 12 && value.trim().length > 0,
);
const otp = z.string().length(otpPolicy.digits).regex(/^[0-9]+$/);

export const signUpSchema = z.strictObject({
  username: usernameSchema,
  email: emailSchema,
  password: newPassword,
});

export const signInSchema = z.strictObject({
  email: emailSchema,
  password,
});

export const verifyOtpSchema = z.strictObject({ email: emailSchema, otp });
export const resendOtpSchema = z.strictObject({ email: emailSchema });
export const forgotPasswordSchema = z.strictObject({ email: emailSchema });
export const resetPasswordSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  newPassword,
});
