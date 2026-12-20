import { defineConfig, devices } from "@playwright/test";
import {
  E2E_API_ORIGIN,
  E2E_API_PORT,
  E2E_SUBMITTER_ID,
  E2E_SUBMITTER_TOKEN,
  E2E_WEB_ORIGIN,
  mergedEnv,
} from "./e2e/helpers";

const env = mergedEnv();

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: E2E_WEB_ORIGIN,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "bun src/index.ts",
      cwd: "apps/api",
      url: `${E2E_API_ORIGIN}/ready`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...env,
        API_PORT: String(E2E_API_PORT),
        API_BASE_URL: E2E_API_ORIGIN,
        BETTER_AUTH_URL: E2E_WEB_ORIGIN,
        BETTER_AUTH_TRUSTED_ORIGINS: `${E2E_WEB_ORIGIN},http://127.0.0.1:${E2E_WEB_ORIGIN.split(":").pop()}`,
        REVIEWER_TOKENS: JSON.stringify({
          [E2E_SUBMITTER_TOKEN]: {
            actorId: E2E_SUBMITTER_ID,
            role: "submitter",
          },
        }),
      },
    },
    {
      command: "bun --bun next start --port 3100",
      cwd: "apps/web",
      url: E2E_WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...env,
        PORT: "3100",
        API_BASE_URL: E2E_API_ORIGIN,
      },
    },
  ],
});
