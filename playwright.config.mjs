import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { channel: process.env.PW_CHANNEL ?? "chrome", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/serve-examples.mjs",
    port: process.env.E2E_APPS ? Number(Object.values(JSON.parse(process.env.E2E_APPS))[0]) : 4301,
    reuseExistingServer: true,
  },
});
