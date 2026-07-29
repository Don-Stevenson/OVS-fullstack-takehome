import { defineConfig, devices } from "@playwright/test";
import path from "path";

const FRONTEND_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const repoRoot = path.resolve(__dirname, "..");

export default defineConfig({
  testDir: "./tests/e2e",
  // Tests read from a shared, real MySQL DB seeded once from
  // db/schema_and_seed.sql rather than an isolated fixture per test, so keep
  // them from running concurrently against it.
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: FRONTEND_URL,
    trace: "on-first-retry",
  },
  // reuseExistingServer means this is a no-op if you already started both
  // servers per the README (`npm run dev` + the PHP built-in server) — it
  // only spins them up itself when they're not already running.
  webServer: [
    {
      command: "npm run dev",
      url: FRONTEND_URL,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "php -S localhost:8000 -t backend-php backend-php/router.php",
      cwd: repoRoot,
      url: `${BACKEND_URL}/get_students.php`,
      reuseExistingServer: true,
      timeout: 15_000,
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
