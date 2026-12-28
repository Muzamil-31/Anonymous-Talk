import { appConfig } from "../config/app";

export function welcomeEmail() {
  const subject = "Welcome to " + appConfig.name;
  const text = "Your email has been verified. Your inbox stays closed until you enable feedback.";
  return { subject, text, html: `<h1>${subject}</h1><p>${text}</p>` };
}
