import "server-only";

import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { authenticateCredentials, isVerifiedAccount } from "../services/auth.service";
import { getAppUrl, getAuthSecret } from "./env";

const sessionSeconds = 24 * 60 * 60;

export function getAuthOptions(): NextAuthOptions {
  const origin = getAppUrl();
  const secure = origin.startsWith("https://");
  if (process.env.NODE_ENV === "production" && !secure) {
    throw new Error("Secure authentication origin required");
  }
  return {
    secret: getAuthSecret(),
    session: { strategy: "jwt", maxAge: sessionSeconds },
    jwt: { maxAge: sessionSeconds },
    // Keep v4's HTTP-only, SameSite=Lax session cookie and built-in CSRF flow.
    useSecureCookies: secure,
    providers: [
      CredentialsProvider({
        name: "Email and password",
        credentials: {
          email: { label: "Email", type: "email" },
          password: { label: "Password", type: "password" },
        },
        async authorize(credentials) {
          try {
            // NextAuth also submits its own CSRF and callback fields.
            return await authenticateCredentials({
              email: credentials?.email,
              password: credentials?.password,
            });
          } catch {
            // Never forward driver exceptions or account-specific failures to v4.
            return null;
          }
        },
      }),
    ],
    callbacks: {
      async redirect({ url }) {
        try {
          const target = new URL(url, origin);
          if (target.origin === origin && !target.username && !target.password &&
              (target.protocol === "https:" || target.protocol === "http:")) {
            return target.href;
          }
        } catch {
          // Malformed callback URLs return to the trusted application root.
        }
        return origin;
      },
      async jwt({ token, user }) {
        // Never accept identity from a client-supplied session update.
        if (user) return {
          userId: user.id,
          sessionVersion: user.sessionVersion,
          validUntil: Date.now() + sessionSeconds * 1000,
        };
        const { userId, sessionVersion, validUntil } = token;
        if (typeof userId !== "string" || typeof sessionVersion !== "number" ||
            typeof validUntil !== "number" || !Number.isSafeInteger(validUntil) || validUntil <= Date.now() ||
            !(await isVerifiedAccount(userId, sessionVersion))) {
          throw new Error("Session unavailable");
        }
        return { userId, sessionVersion, validUntil };
      },
      async session({ token }) {
        if (!token.userId || !token.validUntil) throw new Error("Session unavailable");
        return { user: { id: token.userId }, expires: new Date(token.validUntil).toISOString() };
      },
    },
    logger: {
      error(code) {
        // NextAuth metadata may contain sensitive request or provider details.
        console.error("Authentication error", code);
      },
    },
  };
}
