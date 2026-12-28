import "server-only";

import { otpPolicy } from "../constants/auth";

export function verificationEmail(code: string) {
  if (!new RegExp("^[0-9]{" + otpPolicy.digits + "}$").test(code)) {
    throw new Error("Invalid verification email input.");
  }
  const minutes = otpPolicy.expiresInSeconds / 60;
  const instructions = "Enter this code in the browser where you started signing up.";
  const safety = "Never share this code. If you didn't sign up, ignore this email.";
  const expiry = "This code expires in " + minutes + " minutes.";
  return {
    subject: "Verify your Anonymous Talk email",
    text: [instructions, code, expiry, safety].join("\n\n"),
    html: `<h1>Verify your email</h1><p>${instructions}</p><p><strong>${code}</strong></p><p>${expiry}</p><p>${safety}</p>`,
  };
}
