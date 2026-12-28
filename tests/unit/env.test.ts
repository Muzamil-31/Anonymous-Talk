import { describe, expect, it, vi } from "vitest";
import {
  getAiConfig,
  getAppUrl,
  getAuthSecret,
  getBrevoConfig,
  getEmailConfig,
  getMongoUri,
  getOtpSecret,
} from "../../src/config/env";

// Simulate the React server context for these unit tests only.
vi.mock("server-only", () => ({}));

const fixture = {
  APP_URL: "https://feedback.example.test/",
  MONGODB_URI: "mongodb+srv://tester:synthetic@cluster.example.test/app?retryWrites=true",
  RESEND_API_KEY: "synthetic-mail-key",
  EMAIL_PROVIDER: "brevo",
  BREVO_API_KEY: "synthetic-brevo-key",
  EMAIL_FROM: "Anonymous Talk <noreply@example.test>",
  AUTH_SECRET: "a".repeat(32),
  OTP_SECRET: "b".repeat(32),
};

describe("free-only AI configuration", () => {
  const credentials = { AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "synthetic-key" };

  it.each(["nvidia/nemotron-3.5-super-vl:free", "openrouter/free"])(
    "accepts the exact approved identifier %s without unrelated credentials", model => {
      expect(getAiConfig({ ...credentials, AI_MODEL: model })).toEqual({
        provider: "openrouter", model, apiKey: credentials.OPENROUTER_API_KEY,
      });
    });

  it("defaults only missing or empty model settings to the free router", () => {
    expect(getAiConfig(credentials).model).toBe("openrouter/free");
    expect(getAiConfig({ ...credentials, AI_MODEL: "" }).model).toBe("openrouter/free");
  });

  it.each([
    { AI_PROVIDER: "other" }, { AI_MODEL: " " }, { AI_MODEL: "nvidia/nemotron-3.5-super-vl" },
    { AI_MODEL: "unknown:free" }, { AI_MODEL: "openrouter/free,openrouter/auto" },
    { OPENROUTER_API_KEY: "" }, { OPENROUTER_API_KEY: "invalid key" },
  ])("rejects unsafe routing or credentials without exposing input %#", invalid => {
    const key = Object.keys(invalid)[0];
    expect(() => getAiConfig({ ...credentials, ...invalid })).toThrow(
      new Error("Missing or invalid server configuration for " + key),
    );
  });
});

describe("feature-specific server configuration", () => {
  it("parses the Brevo sender without a Resend key", () => {
    expect(getBrevoConfig({ ...fixture, RESEND_API_KEY: undefined })).toEqual({
      apiKey: fixture.BREVO_API_KEY, sender: { name: "Anonymous Talk", email: "noreply@example.test" },
    });
    expect(getBrevoConfig({ ...fixture, EMAIL_FROM: "test@example.org" }).sender.email).toBe("test@example.org");
    expect(() => getBrevoConfig({ ...fixture, EMAIL_PROVIDER: "resend" })).toThrow("EMAIL_PROVIDER");
    expect(() => getBrevoConfig({ ...fixture, BREVO_API_KEY: "bad key" })).toThrow("BREVO_API_KEY");
  });

  it("returns only the requested settings", () => {
    expect(getAppUrl(fixture)).toBe("https://feedback.example.test");
    expect(getMongoUri(fixture)).toBe(fixture.MONGODB_URI);
    expect(getEmailConfig(fixture)).toEqual({
      from: fixture.EMAIL_FROM,
      apiKey: fixture.RESEND_API_KEY,
    });
    expect(getAuthSecret(fixture)).toBe(fixture.AUTH_SECRET);
    expect(getOtpSecret(fixture)).toBe(fixture.OTP_SECRET);
  });

  it("does not require unrelated settings", () => {
    expect(getAppUrl({ APP_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
    expect(getAuthSecret({ AUTH_SECRET: fixture.AUTH_SECRET })).toBe(fixture.AUTH_SECRET);
    expect(getOtpSecret({ OTP_SECRET: fixture.OTP_SECRET })).toBe(fixture.OTP_SECRET);
    const uri = "mongodb://localhost:27017,other:27018/app";
    expect(getMongoUri({ MONGODB_URI: uri })).toBe(uri);
  });

  const checks = {
    APP_URL: getAppUrl,
    AUTH_SECRET: getAuthSecret,
    OTP_SECRET: getOtpSecret,
    MONGODB_URI: getMongoUri,
    RESEND_API_KEY: getEmailConfig,
    EMAIL_PROVIDER: getBrevoConfig,
    BREVO_API_KEY: getBrevoConfig,
    EMAIL_FROM: getEmailConfig,
  };
  for (const [name, getter] of Object.entries(checks)) {
    it("rejects missing and blank " + name, () => {
      for (const value of [undefined, "", "   "]) {
        expect(() => getter({ ...fixture, [name]: value })).toThrow(name);
      }
    });
  }

  for (const url of ["not a URL", "ftp://host", "https://user:pass@host", "https://host/?key=x"]) {
    it("rejects an invalid origin " + url, () => {
      expect(() => getAppUrl({ APP_URL: url })).toThrow("APP_URL");
    });
  }

  for (const uri of [
    "https://example.test", "mongodb:///test", "mongodb://:27017/db",
    "mongodb://host:65536", "mongodb+srv://cluster.example.test:27017/db",
    "mongodb+srv://host.example.test,other.example.test", "mongodb://user:%ZZ@host/db",
  ]) {
    it("rejects an invalid MongoDB URI " + uri, () => {
      expect(() => getMongoUri({ MONGODB_URI: uri })).toThrow("MONGODB_URI");
    });
  }

  it("rejects short or padded secrets", () => {
    for (const bad of ["s".repeat(31), " ".repeat(32), " " + fixture.AUTH_SECRET]) {
      expect(() => getAuthSecret({ AUTH_SECRET: bad })).toThrow("AUTH_SECRET");
      expect(() => getOtpSecret({ OTP_SECRET: bad })).toThrow("OTP_SECRET");
    }
  });

  it("rejects secret reuse in either direction", () => {
    const reused = { ...fixture, OTP_SECRET: fixture.AUTH_SECRET };
    expect(() => getAuthSecret(reused)).toThrow("must be different");
    expect(() => getOtpSecret(reused)).toThrow("must be different");
  });

  it("rejects invalid senders and header injection", () => {
    for (const from of ["invalid", "user@example.test\r\nBcc: other@example.test"]) {
      expect(() => getEmailConfig({ ...fixture, EMAIL_FROM: from })).toThrow("EMAIL_FROM");
      expect(() => getBrevoConfig({ ...fixture, EMAIL_FROM: from })).toThrow("EMAIL_FROM");
    }
  });

  it("discards the input and raw validation details on failure", () => {
    for (const [name, getter] of Object.entries(checks)) {
      try {
        getter({ ...fixture, [name]: "sensitive test input" });
        expect.unreachable("Invalid synthetic input was accepted");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe("Missing or invalid server configuration for " + name);
        expect((error as Error).cause).toBeUndefined();
        expect(JSON.stringify(error)).toBe("{}");
      }
    }
  });
});
