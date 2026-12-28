import "server-only";

import { after } from "next/server";
import { verificationEmail } from "../emails/verification-otp";
import { welcomeEmail } from "../emails/welcome";
import { sendBrevoEmail } from "../lib/brevo";
import { passwordResetEmail } from "../emails/password-reset";
import { passwordChangedEmail } from "../emails/password-changed";
import { feedbackNotificationEmail } from "../emails/feedback-notification";

// The database transaction has already committed. Neither scheduling nor
// delivery errors should change its public result or expose provider details.
export function scheduleEmail(task: () => Promise<void>) {
  try {
    after(async () => {
      try {
        await task();
      } catch {
        console.warn("Email processing failed.");
      }
    });
  } catch {
    console.warn("Email scheduling failed.");
  }
}

async function deliver(to: string, render: typeof welcomeEmail, idempotencyKey: string) {
  try {
    return await sendBrevoEmail({ to, ...render() }, idempotencyKey);
  } catch {
    // Provider exceptions may include the request body.
    return false;
  }
}

export async function sendVerificationEmail(to: string, code: string, generation: string) {
  return deliver(to, () => verificationEmail(code), "verify-" + generation);
}

export async function sendWelcomeEmail(to: string, userId: string) {
  return deliver(to, welcomeEmail, "welcome-" + userId);
}

export async function sendPasswordResetEmail(to: string, link: string, minutes: number, requestId: string) {
  return deliver(to, () => passwordResetEmail(link, minutes), "password-reset-" + requestId);
}

export async function sendPasswordChangedEmail(to: string, requestId: string) {
  return deliver(to, passwordChangedEmail, "password-changed-" + requestId);
}

export async function sendFeedbackNotification(to: string, messageId: string) {
  return deliver(to, feedbackNotificationEmail, "feedback-" + messageId);
}
