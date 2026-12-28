import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  envDir: false,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    unstubEnvs: true,
    clearMocks: true,
    environment: "node",
    pool: "threads",
    maxWorkers: 1,
    isolate: true,
  },
});
