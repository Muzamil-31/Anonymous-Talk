import { expect, it } from "vitest";

it("rejects the environment module outside React's server context", async () => {
  await expect(import("../../src/config/env")).rejects.toThrow(/Client Component/);
});
