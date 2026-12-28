import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { databaseError } from "../../src/utils/database-error";

const mocks = vi.hoisted(() => ({
  connection: { readyState: 0, asPromise: vi.fn() },
  connect: vi.fn(),
  getMongoUri: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("mongoose", () => ({ default: mocks }));
vi.mock("../../src/config/env", () => ({ getMongoUri: mocks.getMongoUri }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubGlobal("anonymousTalkDatabase", undefined);
  mocks.connection.readyState = 0;
  mocks.getMongoUri.mockReturnValue("mongodb://synthetic.invalid/test");
  mocks.connect.mockImplementation(async () => {
    mocks.connection.readyState = 1;
  });
});

afterEach(() => vi.unstubAllGlobals());

it("imports without reading configuration or opening a connection", async () => {
  await import("../../src/lib/db");
  expect(mocks.getMongoUri).not.toHaveBeenCalled();
  expect(mocks.connect).not.toHaveBeenCalled();
});

it("shares an in-flight connection across concurrent calls and module reloads", async () => {
  const { connectDatabase } = await import("../../src/lib/db");
  let finish!: () => void;
  mocks.connect.mockImplementationOnce(() => new Promise<void>((resolve) => {
    finish = () => {
      mocks.connection.readyState = 1;
      resolve();
    };
  }));
  const first = connectDatabase();
  expect(connectDatabase()).toBe(first);
  vi.resetModules();
  const reloaded = await import("../../src/lib/db");
  expect(reloaded.connectDatabase()).toBe(first);
  finish();
  expect(await first).toBe(mocks.connection);
  expect(await reloaded.connectDatabase()).toBe(mocks.connection);
  expect(mocks.connect).toHaveBeenCalledTimes(1);
  expect(mocks.connect).toHaveBeenCalledWith("mongodb://synthetic.invalid/test",
    expect.objectContaining({ autoCreate: false, autoIndex: false, bufferCommands: false }));
});

it("shares a sanitized failure and allows a later retry", async () => {
  const { connectDatabase } = await import("../../src/lib/db");
  mocks.connect.mockRejectedValueOnce(new Error("mongodb://secret@synthetic.invalid"));
  const first = connectDatabase();
  expect(connectDatabase()).toBe(first);
  await expect(first).rejects.toThrow(/^Database operation failed\.$/);
  await expect(connectDatabase()).resolves.toBe(mocks.connection);
  expect(mocks.connect).toHaveBeenCalledTimes(2);
});

it("does not cache a configuration failure", async () => {
  const { connectDatabase } = await import("../../src/lib/db");
  mocks.getMongoUri.mockImplementationOnce(() => { throw new Error("private"); });
  await expect(connectDatabase()).rejects.toThrow("Database operation failed.");
  expect(mocks.connect).not.toHaveBeenCalled();
  await expect(connectDatabase()).resolves.toBe(mocks.connection);
});

it("rejects during shutdown and reconnects after disconnection", async () => {
  const { connectDatabase } = await import("../../src/lib/db");
  await connectDatabase();
  mocks.connection.readyState = 3;
  await expect(connectDatabase()).rejects.toThrow("Database operation failed.");
  mocks.connection.readyState = 0;
  await connectDatabase();
  expect(mocks.connect).toHaveBeenCalledTimes(2);
});

it("waits for an already opening default connection", async () => {
  const { connectDatabase } = await import("../../src/lib/db");
  mocks.connection.readyState = 2;
  mocks.connection.asPromise.mockImplementation(() => { mocks.connection.readyState = 1; });
  expect(await connectDatabase()).toBe(mocks.connection);
  expect(mocks.connect).not.toHaveBeenCalled();
});

it("discards duplicate key values and driver details", () => {
  const result = databaseError({ code: 11000, keyValue: { email: "private" } });
  expect(result.message).toBe("A unique value is already in use.");
  expect(result.cause).toBeUndefined();
  expect(JSON.stringify(result)).toBe("{}");
});
