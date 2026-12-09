import { defineConfig } from "vitest/config";

// One runner for the whole repo: repo-level tests (config, i18n parity) and every workspace package.
// No passWithNoTests: zero collected tests must fail the gate.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    environment: "node",
  },
});
