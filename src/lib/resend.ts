import "server-only";

import { Resend } from "resend";
import { getEmailConfig } from "../config/env";

let mailer: { client: Resend; from: string } | undefined;

export function getMailer() {
  if (!mailer) {
    const { apiKey, from } = getEmailConfig();
    mailer = { client: new Resend(apiKey), from };
  }
  return mailer;
}
