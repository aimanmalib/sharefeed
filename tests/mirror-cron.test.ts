// Shape checks for scripts/chain/mirror-cron.sh (P4b, ADR 0007): the crontab line it installs and the config it reads.
// Runs with the bare cron environment (PATH=/usr/bin:/bin) so a dependency on nvm or PATH tools would fail here.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const script = join(root, "scripts/chain/mirror-cron.sh");
const mirror = JSON.parse(readFileSync(join(root, "config/sharefeed.json"), "utf8")).sepoliaDemo.mirror;
const run = (...args: string[]) =>
  spawnSync("/bin/bash", [script, ...args], { cwd: "/", env: { HOME: "/nonexistent-home", PATH: "/usr/bin:/bin" }, encoding: "utf8" });

describe("mirror-cron.sh", () => {
  it("prints a tagged crontab line: config schedule, absolute script path, no output mail", () => {
    const r = run("--line");
    expect(r.status).toBe(0);
    const line = r.stdout.trim();
    expect(line.startsWith(`${mirror.cron} /bin/bash /`)).toBe(true);
    expect(line).toContain(`${script} >/dev/null 2>&1`);
    expect(line.endsWith("# SHAREFEED-MIRROR")).toBe(true);
  });

  it("rejects unknown arguments", () => {
    expect(run("--bogus").status).toBe(64);
  });

  it("config: five-field schedule, Node 22 by path, log and lock outside the repo and /tmp", () => {
    expect(mirror.cron.trim().split(/\s+/)).toHaveLength(5);
    expect(mirror.nodeBin).toMatch(/\/v22\.[^/]+\/bin\/node$/);
    for (const p of [mirror.logFile, mirror.lockFile]) {
      expect(p.startsWith("~/")).toBe(true);
      expect(p).not.toMatch(/^\/tmp|\.cache/);
    }
  });
});
