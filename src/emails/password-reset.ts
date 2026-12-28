import "server-only";

export function passwordResetEmail(link: string, minutes: number) {
  const href = link.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const subject = "Reset your Anonymous Talk password";
  const expiry = `This link works once and expires in ${minutes} minutes.`;
  const safety = "If you didn't request this, ignore this email. Never share this link.";
  return {
    subject,
    text: [subject, link, expiry, safety].join("\n\n"),
    html: `<h1>${subject}</h1><p><a href="${href}">Reset password</a></p><p>${expiry}</p><p>${safety}</p>`,
  };
}
