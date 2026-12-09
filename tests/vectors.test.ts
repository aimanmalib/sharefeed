// Shared vectors (evidence/vectors.json) used by BOTH forge (contracts/test/Vectors.t.sol) and vitest.
// These checks lock that every input is copied from the frozen mainnet recording and that each expected value
// follows the ADR 0003 rule (answer * 1e18 / uiMultiplier, rounded down) — so forge and the SDK agree by construction.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isChangePending } from "../packages/sdk/src/index.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const v = read("../evidence/vectors.json");
const ev = read("../evidence/mainnet-p1.json");
const WAD = 10n ** 18n;

const sndk = ev.tokens.find((t: { symbol: string }) => t.symbol === "SNDKc");
const allAnswers = new Set<string>(
  ev.tokens.flatMap((t: { rounds?: { answer: string }[]; headRound?: { answer: string } }) => [
    ...(t.rounds ?? []).map((r) => r.answer),
    ...(t.headRound ? [t.headRound.answer] : []),
  ]),
);
const allMultipliers = new Set<string>(
  ev.tokens.flatMap((t: { change?: { uiMultiplierBefore: string; uiMultiplierAfter: string } }) =>
    t.change ? [t.change.uiMultiplierBefore, t.change.uiMultiplierAfter] : [],
  ),
);

describe("sharePrice vectors", () => {
  const sp = v.sharePrice;
  it("has parallel, non-empty columns", () => {
    expect(sp.answer.length).toBeGreaterThan(0);
    for (const k of ["name", "uiMultiplier", "expected"]) expect(sp[k]).toHaveLength(sp.answer.length);
  });
  it("copies every input from the mainnet recording", () => {
    sp.answer.forEach((a: string) => expect(allAnswers.has(a)).toBe(true));
    sp.uiMultiplier.forEach((m: string) => expect(allMultipliers.has(m)).toBe(true));
  });
  it("expected = answer * 1e18 / uiMultiplier, floor", () => {
    sp.answer.forEach((a: string, i: number) => {
      const e = BigInt(sp.expected[i]);
      const m = BigInt(sp.uiMultiplier[i]);
      expect(e).toBe((BigInt(a) * WAD) / m);
      expect(e * m <= BigInt(a) * WAD && (e + 1n) * m > BigInt(a) * WAD).toBe(true);
    });
  });
  it("includes the SNDKc split: same token price, one eighth the share price", () => {
    const i = sp.name.findIndex((n: string) => n.startsWith("SNDKc same round"));
    expect(BigInt(sp.expected[i]) * 8n).toBe(BigInt(sp.answer[i]));
  });
});

describe("pending vectors", () => {
  const p = v.pending;
  it("match the SDK rule and include both outcomes", () => {
    p.name.forEach((_: string, i: number) => {
      const got = isChangePending(
        {
          uiMultiplier: BigInt(p.uiMultiplier[i]),
          newUIMultiplier: BigInt(p.newUIMultiplier[i]),
          effectiveAt: BigInt(p.effectiveAt[i]),
        },
        BigInt(p.now[i]),
      );
      expect(got).toBe(p.pending[i]);
    });
    expect(p.pending).toContain(true);
    expect(p.pending).toContain(false);
  });
});

describe("twapSndkc replay vectors", () => {
  const t = v.twapSndkc;
  it("are the recorded SNDKc samples, in time order, crossing the change", () => {
    const samples = sndk.samples.filter((s: { round?: unknown }) => s.round);
    expect(t.timestamp).toEqual(samples.map((s: { timestamp: number }) => String(s.timestamp)));
    expect(t.answer).toEqual(samples.map((s: { round: { answer: string } }) => s.round.answer));
    expect(t.uiMultiplier).toEqual(samples.map((s: { uiMultiplier: string }) => s.uiMultiplier));
    expect(t.changeTimestamp).toBe(String(sndk.change.timestamp));
    const ts = t.timestamp.map(Number);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
    expect(ts[0]).toBeLessThan(Number(t.changeTimestamp));
    expect(ts).toContain(Number(t.changeTimestamp) + 3600);
  });
});
