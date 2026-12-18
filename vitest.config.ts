import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    env: { FRAGMENT_FIREWALL_TEST_MEMORY: "1", DATABASE_URL: "", OPENAI_API_KEY: "" },
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 20000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
