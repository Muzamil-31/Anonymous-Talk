import "server-only";

import { getServerSession, type Session } from "next-auth";
import { getAuthOptions } from "../config/auth";

export function getAuthSession(): Promise<Session | null> {
  return getServerSession(getAuthOptions());
}
