// P10d: the README tells judges to run `bash scripts/gerbang-ujian.sh`; macOS ships GNU bash 3.2.
// The Depot gate must build bash 3.2 from the pinned source in config and run the gate under it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const cfg = JSON.parse(read("config/sharefeed.json")).gate.bash32;

export function gateRunsUnderBash32(workflow: string): boolean {
  const lines = workflow.split("\n");
  const build = lines.findIndex((l) => /BASH32=\$\(bash scripts\/ci\/bash32\.sh /.test(l));
  const run = lines.findIndex((l) => /^\s*"\$BASH32" scripts\/gerbang-ujian\.sh\s*$/.test(l));
  return build >= 0 && run > build;
}

describe("gate under bash 3.2", () => {
  it("config pins a 3.2 release with its sha256", () => {
    expect(cfg.version).toMatch(/^3\.2\.\d+$/);
    expect(cfg.url).toBe(`https://ftp.gnu.org/gnu/bash/bash-${cfg.version}.tar.gz`);
    expect(cfg.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("the Depot workflow builds bash 3.2 and runs the gate under it", () => {
    expect(gateRunsUnderBash32(read(".depot/workflows/gerbang.yml"))).toBe(true);
  });

  it("a workflow that runs the gate with the runner's bash is rejected", () => {
    expect(gateRunsUnderBash32("      - run: bash scripts/gerbang-ujian.sh\n")).toBe(false);
    expect(gateRunsUnderBash32('          "$BASH32" scripts/gerbang-ujian.sh\n')).toBe(false);
  });

  it("the build script reads every value from config and checks the sha256", () => {
    const s = read("scripts/ci/bash32.sh");
    expect(s).not.toMatch(/3\.2\.\d+|ftp\.gnu\.org|[0-9a-f]{64}/);
    expect(s).toMatch(/sha256sum -c/);
  });

  it("the gate prints the bash version it runs under", () => {
    expect(read("scripts/gerbang-ujian.sh")).toMatch(/echo "gerbang-ujian: bash \$BASH_VERSION"/);
  });
});
