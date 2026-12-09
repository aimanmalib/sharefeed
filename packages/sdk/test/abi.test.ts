// The SDK's hand-written ABIs must match the Solidity source: every function exists with the same outputs,
// every error exists with the same parameter types.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { erc8056Abi, shareFeedAbi } from "../src/index.ts";

const src = (f: string) => readFileSync(new URL(`../../../contracts/src/${f}`, import.meta.url), "utf8").replace(/\s+/g, " ");
const shareFeed = src("ShareFeed.sol");
const erc8056 = src("interfaces/IERC8056.sol");

const outTypes = (sol: string, name: string) => {
  const m = sol.match(new RegExp(`function ${name}\\([^)]*\\)[^{;]*?returns \\(([^)]*)\\)`));
  if (m) return m[1]!.split(",").map((p) => p.trim().split(" ")[0]);
  // public immutable getter: "<type> public immutable <name>;"
  const g = sol.match(new RegExp(`(\\w+) public immutable ${name};`));
  return g ? [g[1] === "IAggregatorV3" || g[1] === "IERC8056" ? "address" : g[1]] : null;
};

describe("SDK ABIs match contracts/src", () => {
  it("ShareFeed functions and outputs", () => {
    for (const f of shareFeedAbi.filter((x) => x.type === "function")) {
      expect(outTypes(shareFeed, f.name), f.name).toEqual(f.outputs.map((o) => o.type));
    }
  });
  it("ShareFeed errors", () => {
    for (const e of shareFeedAbi.filter((x) => x.type === "error")) {
      const m = shareFeed.match(new RegExp(`error ${e.name}\\(([^)]*)\\);`));
      expect(m, e.name).not.toBeNull();
      const types = m![1]!.trim() === "" ? [] : m![1]!.split(",").map((p) => p.trim().split(" ")[0]);
      expect(types, e.name).toEqual(e.inputs.map((i) => i.type));
    }
  });
  it("ERC-8056 functions", () => {
    for (const f of erc8056Abi) expect(outTypes(erc8056, f.name), f.name).toEqual(["uint256"]);
  });
});
