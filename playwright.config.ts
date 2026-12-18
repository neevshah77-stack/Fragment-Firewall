import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:3217",
    headless: true,
    channel: process.env.PLAYWRIGHT_USE_BUNDLED === "1" ? undefined : "chrome",
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p 3217",
    env: {
      FRAGMENT_FIREWALL_TEST_MEMORY: "1",
      DATABASE_URL: "",
      OPENAI_API_KEY: "",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    url: "http://127.0.0.1:3217",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
