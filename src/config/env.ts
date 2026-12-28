import "server-only";

import { isIP } from "node:net";
import { z } from "zod";
import { aiPolicy } from "./ai";

type Environment = Readonly<Record<string, string | undefined>>;

function validHost(address: string, srv: boolean): boolean {
  const parts = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(address);
  if (!parts) return false;
  const [, host, port] = parts;
  if (port && (srv || Number(port) < 1 || Number(port) > 65535)) return false;
  if (host.startsWith("[")) return !srv && isIP(host.slice(1, -1)) === 6;
  if (/^[\d.]+$/.test(host)) return !srv && isIP(host) === 4;
  const labels = host.split(".");
  return (
    (!srv || labels.length > 1) &&
    host.length <= 253 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
  );
}

// Check connection-string structure locally. Only the driver can verify a connection.
function validMongoUri(uri: string): boolean {
  if (/[\s#\\]|%(?![a-f0-9]{2})/i.test(uri)) return false;
  const parts = /^(mongodb(?:\+srv)?):\/\/([^/?]+)(?:\/[^/?]*(?:\?.+)?)?$/.exec(uri);
  if (!parts) return false;
  const [, scheme, authority] = parts;
  const srv = scheme === "mongodb+srv";
  const at = authority.lastIndexOf("@");
  if (at >= 0 && !/^[^@$:[\]]+(?::[^@$:[\]]*)?$/.test(authority.slice(0, at))) {
    return false;
  }
  const hosts = authority.slice(at + 1).split(",");
  return (!srv || hosts.length === 1) && hosts.every((host) => validHost(host, srv));
}

const namedSender = /^([^<>\r\n]+) <([^<>]+)>$/;
const secret = z.string().min(32).refine((value) => value.trim() === value);
const schemas = {
  AI_PROVIDER: z.literal(aiPolicy.provider),
  AI_MODEL: z.enum(aiPolicy.allowedModels),
  OPENROUTER_API_KEY: z.string().regex(/^\S+$/),
  MONGODB_URI: z.string().refine(validMongoUri),
  AUTH_SECRET: secret,
  OTP_SECRET: secret,
  RESEND_API_KEY: z.string().regex(/^\S+$/),
  EMAIL_PROVIDER: z.literal("brevo"),
  BREVO_API_KEY: z.string().regex(/^[!-~]+$/),
  EMAIL_FROM: z.string().refine((value) => {
    const parts = namedSender.exec(value);
    return !/[\r\n\t]/.test(value) && parts?.[1].trim() !== "" && z.email().safeParse(parts?.[2] ?? value).success;
  }),
  APP_URL: z.string().refine((value) => {
    if (!/^https?:\/\/[^\s/?#@\\]+\/?$/i.test(value)) return false;
    return URL.canParse(value);
  }),
};

function read(source: Environment, key: keyof typeof schemas): string {
  const result = schemas[key].safeParse(source[key]);
  if (!result.success) {
    throw new Error("Missing or invalid server configuration for " + key);
  }
  return result.data;
}

export function getMongoUri(source: Environment = process.env): string {
  return read(source, "MONGODB_URI");
}

export function getAppUrl(source: Environment = process.env): string {
  return new URL(read(source, "APP_URL")).origin;
}

export function getBrevoConfig(source: Environment = process.env) {
  read(source, "EMAIL_PROVIDER");
  const apiKey = read(source, "BREVO_API_KEY");
  const from = read(source, "EMAIL_FROM");
  const parts = namedSender.exec(from);
  return { apiKey, sender: { name: parts?.[1].trim(), email: parts?.[2] ?? from } };
}

// Legacy Resend client only. Never pass it the Brevo credential.
export function getEmailConfig(source: Environment = process.env) {
  return {
    apiKey: read(source, "RESEND_API_KEY"),
    from: read(source, "EMAIL_FROM"),
  };
}

function readSecret(source: Environment, key: "AUTH_SECRET" | "OTP_SECRET") {
  const value = read(source, key);
  const other = key === "AUTH_SECRET" ? source.OTP_SECRET : source.AUTH_SECRET;
  if (value === other) {
    throw new Error("AUTH_SECRET and OTP_SECRET must be different");
  }
  return value;
}

export function getAuthSecret(source: Environment = process.env): string {
  return readSecret(source, "AUTH_SECRET");
}

export function getOtpSecret(source: Environment = process.env): string {
  return readSecret(source, "OTP_SECRET");
}

export function getAiConfig(source: Environment = process.env) {
  const model = source.AI_MODEL === undefined || source.AI_MODEL === ""
    ? aiPolicy.model
    : read(source, "AI_MODEL");
  return {
    provider: read(source, "AI_PROVIDER"),
    model,
    apiKey: read(source, "OPENROUTER_API_KEY"),
  };
}
