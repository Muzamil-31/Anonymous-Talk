import { appConfig } from "../config/app";

export function feedbackNotificationEmail() {
  const subject = "New feedback on " + appConfig.name;
  const text = "You received anonymous feedback. Sign in to your private inbox to read it.";
  return { subject, text, html: `<h1>${subject}</h1><p>${text}</p>` };
}
