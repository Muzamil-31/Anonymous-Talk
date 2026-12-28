import "server-only";

export class DatabaseUnavailableError extends Error {
  constructor() {
    super("Database operation failed.");
  }
}

export function databaseError(error: unknown): Error {
  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    return new Error("A unique value is already in use.");
  }
  // Driver messages, causes and key values can contain credentials or user data.
  return new DatabaseUnavailableError();
}
