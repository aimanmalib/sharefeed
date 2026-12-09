// Runs scripts/chain/verify-sepolia.sh against the recorded anvil rehearsal with a fake forge that logs its argv and
// cwd. Guards the script's paths (it once cd'd to scripts/contracts) and the source path it builds per contract.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const script = join(root, "scripts/chain/verify-sepolia.sh");
const rehearsal = join(root, "evidence/anvil-rehearsal-p4.json");
const work = mkdtempSync(join(tmpdir(), "sharefeed-verify-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("verify-sepolia.sh", () => {
  const log = join(work, "forge.log");
  const fake = join(work, "fake-forge");
  writeFileSync(fake, `#!/usr/bin/env bash\necho "$PWD|$*" >> "${log}"\necho verified\n`);
  chmodSync(fake, 0o755);
  // Relative $1 from the repo root proves the deployments file is resolved before the script changes directory.
  const out = execFileSync("bash", [script, "evidence/anvil-rehearsal-p4.json"], {
    cwd: root,
    env: { ...process.env, FORGE: fake, VERIFY_GAP_S: "0" },
    encoding: "utf8",
  });
  const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => {
    const [cwd = "", argv = ""] = l.split("|");
    return { cwd, argv: argv.split(" ") };
  });
  const deployed = JSON.parse(readFileSync(rehearsal, "utf8")).txs.filter((t: { address?: string }) => t.address);

  it("calls forge once per deployed contract, from contracts/", () => {
    expect(calls.length).toBe(deployed.length);
    for (const { cwd } of calls) expect(cwd).toBe(join(root, "contracts"));
    expect(out).toContain("verified");
  });

  it("passes address, an existing source path, chain id, sourcify and ctor args", () => {
    const chainId = JSON.parse(readFileSync(rehearsal, "utf8")).chainId;
    deployed.forEach((t: { address: string; contract: string; ctorArgs: string }, i: number) => {
      const argv = calls[i]?.argv ?? [];
      expect(argv.slice(0, 2)).toEqual(["verify-contract", t.address]);
      const [file = "", name] = (argv[2] ?? "").split(":");
      expect(name).toBe(t.contract);
      expect(existsSync(join(root, "contracts", file))).toBe(true);
      expect(argv).toContain("sourcify");
      expect(argv[argv.indexOf("--chain") + 1]).toBe(String(chainId));
      expect(argv[argv.indexOf("--constructor-args") + 1]).toBe(t.ctorArgs);
    });
  });
});

describe("verify-sepolia.sh on the split deployments record", () => {
  // deployments/base-sepolia.json keeps addresses only; the script must find the transactions in base-sepolia.txs.json.
  const log = join(work, "forge-split.log");
  const fake = join(work, "fake-forge-split");
  writeFileSync(fake, `#!/usr/bin/env bash\necho "$*" >> "${log}"\n`);
  chmodSync(fake, 0o755);
  execFileSync("bash", [script], { cwd: root, env: { ...process.env, FORGE: fake, VERIFY_GAP_S: "0" }, encoding: "utf8" });
  const calls = readFileSync(log, "utf8").trim().split("\n");
  const created = JSON.parse(readFileSync(join(root, "deployments/base-sepolia.txs.json"), "utf8")).txs.filter((t: { address?: string }) => t.address);

  it("verifies every created contract with its recorded ctor args", () => {
    expect(calls.length).toBe(created.length);
    created.forEach((t: { address: string; ctorArgs: string }, i: number) => {
      expect(calls[i]).toContain(`verify-contract ${t.address} `);
      expect(calls[i]).toContain(`--constructor-args ${t.ctorArgs} `);
    });
  });
});
