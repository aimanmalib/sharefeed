import { defineConfig, devices } from "@playwright/test";

// Demo site checks (apps/web): WebKit iPhone 13, WebKit at 320 px, Chromium 1440. The built site is served by
// `vite preview`; tests block every external host, so they run offline against the recorded values.
const port = 4317;
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [["dot"], ["json", { outputFile: ".playwright-result.json" }]] : [["list"], ["json", { outputFile: ".playwright-result.json" }]],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "off" },
  webServer: {
    command: `pnpm --filter @sharefeed/web build && pnpm --filter @sharefeed/web exec vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: "webkit-iphone13", use: { ...devices["iPhone 13"] } },
    { name: "webkit-320", use: { ...devices["iPhone SE"], viewport: { width: 320, height: 640 } } },
    { name: "chromium-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
});
