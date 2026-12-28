import { expect, it, vi } from "vitest";
import { User } from "../../src/models/user.model";

vi.mock("server-only", () => ({}));

const fixture = {
  username: "  Test_User  ",
  email: "  Example@Example.Test  ",
  passwordHash: "$2b$12$" + "x".repeat(53),
};

it("normalizes identifiers and defaults to unverified and closed", async () => {
  const user = new User(fixture);
  await user.validate();
  expect(user.username).toBe("test_user");
  expect(user.email).toBe("example@example.test");
  expect(user.isVerified).toBe(false);
  expect(user.acceptsMessages).toBe(false);
  expect(User.schema.path("createdAt").instance).toBe("Date");
  expect(User.schema.path("updatedAt").instance).toBe("Date");
});

it.each(["username", "email", "passwordHash"])("requires %s", async (key) => {
  await expect(new User({ ...fixture, [key]: undefined }).validate())
    .rejects.toHaveProperty("errors." + key);
});

it("rejects invalid identifiers and plaintext in the hash field", async () => {
  const user = new User({ username: "bad name", email: "bad", passwordHash: "plaintext" });
  await expect(user.validate()).rejects.toMatchObject({
    errors: { username: expect.anything(), email: expect.anything(), passwordHash: expect.anything() },
  });
});

it("protects the hash in queries and both default serialization paths", () => {
  const user = new User(fixture);
  expect(User.schema.path("passwordHash").options.select).toBe(false);
  expect(user.passwordHash).toBe(fixture.passwordHash);
  for (const value of [user.toObject(), JSON.parse(JSON.stringify(user))]) {
    expect(value).not.toHaveProperty("passwordHash");
    expect(value).not.toHaveProperty("email");
    expect(value.username).toBe("test_user");
  }
});

it("declares separate unique indexes without enabling automatic creation", () => {
  expect(User.schema.options.autoIndex).toBe(false);
  expect(User.schema.options.autoCreate).toBe(false);
  for (const field of ["username", "email"]) {
    expect(User.schema.indexes()).toContainEqual([
      { [field]: 1 }, expect.objectContaining({ unique: true }),
    ]);
  }
});

it("reuses the compiled user model", async () => {
  vi.resetModules();
  expect((await import("../../src/models/user.model")).User).toBe(User);
});
