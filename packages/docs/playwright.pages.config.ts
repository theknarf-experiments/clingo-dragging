import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "deployment.spec.ts",
  timeout: 30_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm preview --port 4173 --strictPort",
    url: `http://127.0.0.1:4173${process.env.DOCS_BASE || "/"}`,
    reuseExistingServer: false,
  },
});
