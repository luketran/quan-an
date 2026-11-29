import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    env: { PGLITE_DIR: "memory://", AUTH_SECRET: "test-secret" },
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
