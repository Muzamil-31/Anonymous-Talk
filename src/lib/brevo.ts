import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { getBrevoConfig } from "../config/env";

const endpoint = "https://api.brevo.com/v3/smtp/email";
const accepted = z.object({ messageId: z.string().trim().min(1) });

type Email = { to: string; subject: string; html: string; text: string };
type Failure = "configuration_error" | "authentication_failed" | "provider_rate_limited" |
  "provider_rejected" | "timeout" | "network_failure" | "invalid_response";

function failed(reason: Failure) {
  if (process.env.NODE_ENV === "development") console.warn("[Email]", reason);
  return false;
}

// UUIDv5 in the URL namespace. Only the logical event, never the OTP or recipient, identifies a send.
function eventUuid(event: string) {
  const bytes = createHash("sha1")
    .update(Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex"))
    .update("urn:anonymous-talk:email:" + event)
    .digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function sendBrevoEmail(message: Email, event: string): Promise<boolean> {
  let config;
  try {
    config = getBrevoConfig();
  } catch {
    return failed("configuration_error");
  }

  // A timeout leaves acceptance uncertain. Never automatically repeat the POST.
  const signal = AbortSignal.timeout(10_000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: { "api-key": config.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: config.sender,
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        headers: { idempotencyKey: eventUuid(event) },
      }),
    });
    if (response.status === 401 || response.status === 403) return failed("authentication_failed");
    if (response.status === 429) return failed("provider_rate_limited");
    if (response.status !== 201) return failed("provider_rejected");
    return accepted.safeParse(await response.json()).success || failed("invalid_response");
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) return failed("timeout");
    return failed(error instanceof SyntaxError ? "invalid_response" : "network_failure");
  }
}
