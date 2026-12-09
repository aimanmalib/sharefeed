// Offline checks on the recorded Base Sepolia deployment (deployments/base-sepolia.json, ADR 0005) and its Sourcify
// evidence. These pin the SHAPE and the internal arithmetic of a frozen record, not live prices: the share price in
// `checks` must equal the mirrored token answer × 1e18 / multiplier, recomputed here without the deploy script.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getAddress, isAddress } from "viem";
import { builderSuffix } from "../scripts/chain/sepolia-plan.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const dep = read("deployments/base-sepolia.json");
const txLog = read("deployments/base-sepolia.txs.json");
const sourcify = read("evidence/sourcify-base-sepolia.json");
const cfg = read("config/sharefeed.json");
const demo = cfg.sepoliaDemo;
const WAD = 10n ** 18n;

type Tx = { step: string; from: string; hash: string; block: number; suffix: boolean; address?: string; contract?: string; ctorArgs?: string };
const txs: Tx[] = txLog.txs;
const created = txs.filter((t) => t.address);

describe("deployments/base-sepolia.json", () => {
  it("is Base Sepolia, built with the configured builder code, from project wallets only", () => {
    expect(dep.chainId).toBe(cfg.rpc.baseSepolia.chainId);
    expect(dep.builderCode).toBe(demo.builderCode.code);
    expect(txLog.chainId).toBe(dep.chainId);
    expect(txLog.builderCode).toBe(dep.builderCode);
    expect(txLog.builderSuffix).toBe(builderSuffix([demo.builderCode.code]));
    const roles = new Set(demo.projectWallets.map((w: { role: string }) => w.role));
    for (const t of txs) {
      expect(roles.has(t.from)).toBe(true);
      expect(t.suffix).toBe(true);
      expect(t.hash).toMatch(/^0x[0-9a-f]{64}$/);
    }
  });

  // Address scanners (the project gate checks eth_getCode on every 0x…40-hex match) must never read a tx hash or
  // calldata as an address: the record holds contract addresses only; hashes, calldata and wallets live in base-sepolia.txs.json.
  it("holds addresses only: every 0x hex value is exactly 20 bytes", () => {
    const hex = JSON.stringify(dep).match(/0x[0-9a-fA-F]+/g) ?? [];
    expect(hex.length).toBeGreaterThan(0);
    for (const h of hex) expect(h.length, h).toBe(42);
    expect(dep.txs).toBeUndefined();
    // EOAs have no code: wallets belong to the tx log, so every address here is a deployed contract.
    expect(dep.projectWallets).toBeUndefined();
    expect(txLog.projectWallets).toEqual(demo.projectWallets);
  });

  it("has one transaction per step, in non-decreasing block order", () => {
    expect(new Set(txs.map((t) => t.step)).size).toBe(txs.length);
    for (let i = 1; i < txs.length; i++) expect(txs[i]!.block).toBeGreaterThanOrEqual(txs[i - 1]!.block);
  });

  it("lists a token, feed, ShareFeed and TWAP for every mirrored token and the replay token, all created here", () => {
    const createdSet = new Set(created.map((t) => getAddress(t.address!)));
    for (const sym of [...demo.mirrorTokens, demo.replay.symbol]) {
      const c = dep.contracts[sym];
      for (const k of ["b20", "feed", "shareFeed", "twap"]) {
        expect(isAddress(c[k])).toBe(true);
        expect(createdSet.has(getAddress(c[k]))).toBe(true);
      }
    }
    // The replay token reads the SNDKc mirror feed rather than a feed of its own.
    expect(dep.contracts[demo.replay.symbol].feed).toBe(dep.contracts[demo.replay.feedOf].feed);
  });

  it("records share price = token answer × 1e18 / multiplier for every ShareFeed", () => {
    for (const [sym, c] of Object.entries<Record<string, string | string[]>>(dep.checks)) {
      const answer = BigInt(c.mirroredTokenAnswer as string);
      const mult = BigInt(c.multiplier as string);
      expect(BigInt(c.latestRoundDataAnswer as string), sym).toBe((answer * WAD) / mult);
      expect(c.expected).toBe(c.latestRoundDataAnswer);
    }
  });

  it("shows the replay token's scheduled change as pending and the live mirrors as settled", () => {
    const [pending, current, next, effectiveAt, secondsUntil] = dep.checks[demo.replay.symbol].pendingAction;
    expect(pending).toBe(true);
    expect(current).toBe(demo.replay.fromMultiplier);
    expect(next).toBe(demo.replay.toMultiplier);
    expect(Number(effectiveAt)).toBeGreaterThan(0);
    expect(Number(secondsUntil)).toBeGreaterThan(0);
    expect(Number(secondsUntil)).toBeLessThanOrEqual(demo.replay.leadSeconds);
    for (const sym of demo.mirrorTokens) expect(dep.checks[sym].pendingAction[0]).toBe(false);
  });

  it("keeps creation ctor args for Sourcify and two project checkpoints on the replay TWAP", () => {
    for (const t of created) {
      expect(t.contract).toMatch(/^(MockB20|MockFeed|ShareFeed|ShareTwap)$/);
      expect(t.ctorArgs).toMatch(/^0x([0-9a-f]{64})*$/);
    }
    const cps = txs.filter((t) => t.step.startsWith(`${demo.replay.symbol}.twap.checkpoint.`));
    expect(cps.length).toBe(2);
    for (const t of cps) expect(t.from).toBe("cermin");
  });
});

describe("evidence/sourcify-base-sepolia.json", () => {
  it("covers every created contract with a runtime match", () => {
    expect(sourcify.chainId).toBe(dep.chainId);
    const byAddr = new Map<string, { match: string; runtimeMatch: string; contract: string }>(
      sourcify.contracts.map((c: { address: string }) => [getAddress(c.address), c]),
    );
    expect(byAddr.size).toBe(created.length);
    for (const t of created) {
      const s = byAddr.get(getAddress(t.address!));
      expect(s, t.step).toBeDefined();
      expect(s!.contract).toBe(t.contract);
      expect(["exact_match", "match"]).toContain(s!.runtimeMatch);
    }
  });
});
