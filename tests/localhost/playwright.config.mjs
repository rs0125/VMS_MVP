import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import rootConfig from "../../playwright.config.ts";
const base = rootConfig.default ?? rootConfig;

// Independent from the seeded Supabase project. Never reuse a running app.
const env = {
  NEXT_PUBLIC_SITE_ORIGIN: "http://localhost:3000",
  SUPABASE_URL: "http://127.0.0.1:54329",
  SUPABASE_ANON_KEY: "sb_publishable_local_test",
  SUPABASE_SERVICE_ROLE_KEY: randomUUID(),
};
export default defineConfig({
  ...base,
  testDir: "..",
  projects: [
    ...base.projects.map((project) => ({ ...project, testMatch: "**/e2e/*.spec.ts" })),
    { name: "database", testMatch: "**/localhost/*.spec.mjs" },
  ],
  metadata: { localPostgres: true },
  webServer: [
    {
      command: "node --experimental-strip-types tests/localhost/server.mjs",
      url: env.SUPABASE_URL + "/ready",
      cwd: process.cwd(),
      env,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
    },
    {
      ...base.webServer,
      command: "npm run start -- --hostname 127.0.0.1",
      cwd: process.cwd(),
      env,
      reuseExistingServer: false,
    },
  ],
});
