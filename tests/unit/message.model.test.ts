import { Types } from "mongoose";
import { expect, it, vi } from "vitest";
import { Message } from "../../src/models/message.model";

vi.mock("server-only", () => ({}));

const recipient = new Types.ObjectId();

it("assigns an ID, trims content and defaults to unread", async () => {
  const message = new Message({ recipient, content: "  Feedback  " });
  await message.validate();
  expect(message._id).toBeInstanceOf(Types.ObjectId);
  expect(message.recipient.equals(recipient)).toBe(true);
  expect(message.content).toBe("Feedback");
  expect(message.isRead).toBe(false);
  expect(Message.schema.path("createdAt").instance).toBe("Date");
  expect(Message.schema.path("recipient").options.ref).toBe("User");
});

it.each([undefined, "invalid"])("rejects a missing or invalid recipient", async (id) => {
  await expect(new Message({ recipient: id, content: "hello" }).validate())
    .rejects.toHaveProperty("errors.recipient");
});

it.each([undefined, "", "   ", 123, "x".repeat(1001)])(
  "rejects invalid content (case %#)",
  async (content) => {
    await expect(new Message({ recipient, content }).validate())
      .rejects.toHaveProperty("errors.content");
  },
);

it("accepts the maximum length and rejects sender fields", async () => {
  await new Message({ recipient, content: "x".repeat(1000) }).validate();
  expect(() => new Message({ recipient, content: "test", sender: "private" }))
    .toThrow(/sender/);
});

it("declares a stable inbox index without creating it", () => {
  expect(Message.schema.options.autoCreate).toBe(false);
  expect(Message.schema.options.autoIndex).toBe(false);
  expect(Message.schema.indexes()).toContainEqual([
    { recipient: 1, createdAt: -1, _id: -1 }, expect.any(Object),
  ]);
});

it("reuses the compiled message model", async () => {
  vi.resetModules();
  expect((await import("../../src/models/message.model")).Message).toBe(Message);
});
