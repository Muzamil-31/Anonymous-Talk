import "server-only";

import { compare, hash, truncates } from "bcryptjs";
import { RequestValidationError } from "../utils/api-error";

export async function hashPassword(password: string): Promise<string> {
  if (truncates(password)) throw new RequestValidationError();
  return hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (truncates(password)) return false;
  return compare(password, passwordHash);
}

export async function hashReplacementPassword(password: string, currentHash: string) {
  if (await verifyPassword(password, currentHash)) throw new RequestValidationError();
  return hashPassword(password);
}
