// Offline checks on the recorded P1 mainnet fixture (evidence/mainnet-p1.json). These lock the SHAPE of the
// recording and the conclusions drawn from it (docs/RESEARCH.md), not live prices: the file is a frozen recording.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isChangePending, type MultiplierState } from "../packages/sdk/src/index.ts";

const ev = JSON.parse(readFileSync(new URL("../evidence/mainnet-p1.json", import.meta.url), "utf8"));
const tokens = JSON.parse(readFileSync(new URL("../config/tokens.json", import.meta.url), "utf8"));
const topics = JSON.parse(readFileSync(new URL("../config/sharefeed.json", import.meta.url), "utf8")).topics;
const WAD = 10n ** 18n;

const st = (s: { uiMultiplier: string; newUIMultiplier: string; effectiveAt: number }): MultiplierState => ({
  uiMultiplier: BigInt(s.uiMultiplier),
  newUIMultiplier: BigInt(s.newUIMultiplier),
  effectiveAt: BigInt(s.effectiveAt),
});
const bySymbol = (sym: string) => ev.tokens.find((t: { symbol: string }) => t.symbol === sym);
const sndk = bySymbol("SNDKc");

describe("P1 fixture shape", () => {
  it("is a Base mainnet recording with one entry per token that has a feed", () => {
    expect(ev.chainId).toBe(8453);
    const withFeed = tokens.tokens.filter((t: { feed?: string }) => t.feed).map((t: { symbol: string }) => t.symbol);
    expect(ev.tokens.map((t: { symbol: string }) => t.symbol).sort()).toEqual(withFeed.sort());
  });

  it("each feed is the on-chain 'Coinbase <TICKER>' aggregator with 8 decimals", () => {
    for (const t of ev.tokens) {
      const cfg = tokens.tokens.find((x: { symbol: string }) => x.symbol === t.symbol);
      expect(t.feed.address.toLowerCase()).toBe(cfg.feed.toLowerCase());
      expect(t.feed.description).toBe(`Coinbase ${cfg.ticker}`);
      expect(t.feed.decimals).toBe(8);
    }
  });

  it("the change block is the first block showing the new multiplier", () => {
    for (const t of ev.tokens) {
      const c = t.change;
      expect(c.uiMultiplierBefore).not.toBe(c.uiMultiplierAfter);
      expect(c.stateBefore.uiMultiplier).toBe(c.uiMultiplierBefore);
      expect(c.stateAfter.uiMultiplier).toBe(c.uiMultiplierAfter);
      const at0 = t.samples.find((s: { offsetSeconds: number }) => s.offsetSeconds === 0);
      expect(at0.block).toBe(c.block);
      for (const s of t.samples) {
        if (s.uiMultiplier === null) continue; // before the token's first mint
        expect(s.uiMultiplier).toBe(s.block < c.block ? c.uiMultiplierBefore : c.uiMultiplierAfter);
      }
    }
  });
});

describe("P1 findings", () => {
  it("SNDKc 1 -> 8 was scheduled, then took effect by time alone at effectiveAt (no tx in the change block)", () => {
    const c = sndk.change;
    expect(BigInt(c.uiMultiplierAfter) / BigInt(c.uiMultiplierBefore)).toBe(8n);
    expect(c.logs).toEqual([]);
    expect(c.previousBlockTimestamp).toBeLessThan(c.stateAfter.effectiveAt);
    expect(c.timestamp).toBeGreaterThanOrEqual(c.stateAfter.effectiveAt);
    // The announcement carried UIMultiplierUpdated and came hours before the change.
    expect(sndk.schedule.logs.map((l: { topic0: string }) => l.topic0)).toContain(topics.UIMultiplierUpdated);
    expect(sndk.schedule.leadSeconds).toBeGreaterThan(3600);
  });

  it("NVDAc's dividend change happened in a transaction carrying UIMultiplierUpdated", () => {
    const nv = bySymbol("NVDAc");
    expect(nv.schedule).toBeNull();
    expect(nv.change.logs.map((l: { topic0: string }) => l.topic0)).toContain(topics.UIMultiplierUpdated);
  });

  it("pending rule: true while scheduled, false after, although newUIMultiplier stays non-zero", () => {
    const before = st(sndk.schedule.stateAtBlock);
    expect(isChangePending(before, BigInt(sndk.schedule.timestamp))).toBe(true);
    expect(isChangePending(st(sndk.change.stateBefore), BigInt(sndk.change.previousBlockTimestamp))).toBe(true);
    const head = st(sndk.stateAtHead);
    expect(head.newUIMultiplier).not.toBe(0n); // the naive `!= 0` rule would say "pending" here
    expect(isChangePending(head, BigInt(ev.head.timestamp))).toBe(false);
    for (const p of ev.pendingCheck) expect(isChangePending(st(p), BigInt(ev.head.timestamp))).toBe(false);
  });

  it("the Coinbase SNDK feed is per TOKEN: first round after the 8x change moved < 10 %, not / 8", () => {
    const [last, first] = sndk.rounds;
    expect(last.updatedAt).toBeLessThan(sndk.change.timestamp);
    expect(first.updatedAt).toBeGreaterThan(sndk.change.timestamp);
    const ratio = Number(first.answer) / Number(last.answer);
    expect(Math.abs(ratio - 1)).toBeLessThan(0.1);
    expect(Math.abs(ratio - 1 / 8)).toBeGreaterThan(0.5);
    // Read as a share price, the same pair would jump ~8x down: share = token * 1e18 / multiplier.
    const shareBefore = (BigInt(last.answer) * WAD) / BigInt(sndk.change.uiMultiplierBefore);
    const shareAfter = (BigInt(first.answer) * WAD) / BigInt(sndk.change.uiMultiplierAfter);
    expect(Number(shareAfter) / Number(shareBefore)).toBeLessThan(0.15);
  });

  it("the pool price (per token, USD) did not drop 8x across the change hour", () => {
    const candles = sndk.pool.candles as { t: number; close: number }[];
    const pre = candles.filter((c) => c.t < sndk.change.timestamp).at(-1)!;
    const post = candles.find((c) => c.t >= sndk.change.timestamp)!;
    expect(Math.abs(post.close / pre.close - 1)).toBeLessThan(0.1);
  });
});
