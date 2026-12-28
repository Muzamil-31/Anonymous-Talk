export function passwordChangedEmail() {
  const subject = "Your Anonymous Talk password was changed";
  const notice = "Your previous sessions have been invalidated. Sign in with your new password.";
  const safety = "If you did not make this change, secure your email account and request a new password reset immediately.";
  return {
    subject,
    text: [subject, notice, safety].join("\n\n"),
    html: `<h1>${subject}</h1><p>${notice}</p><p>${safety}</p>`,
  };
}
