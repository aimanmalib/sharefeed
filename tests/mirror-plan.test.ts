// Offline tests for the Sepolia mirror refresh planner (scripts/chain/mirror-plan.ts, ADR 0007). Values are a frozen
// fixture shaped like the 9 Dec 2026 deployment, not live prices.
import { describe, expect, it } from "vitest";
import { freshForSeconds, isPending, planMirror, type MainnetToken, type SepoliaToken } from "../scripts/chain/mirror-plan.ts";

const NOW = 1_797_000_000n;
const WAD = 10n ** 18n;
const FEED = "0x00000000000000000000000000000000000000f1";
const B20 = "0x00000000000000000000000000000000000000b1";

const main = (o: Partial<MainnetToken> = {}): MainnetToken => ({
  symbol: "SNDKc",
  answer: 75_000_000_000n,
  updatedAt: NOW - 300n,
  uiMultiplier: 8n * WAD,
  newUIMultiplier: 8n * WAD,
  effectiveAt: 1_795_150_800n,
  ...o,
});
const sep = (o: Partial<SepoliaToken> = {}): SepoliaToken => ({
  symbol: "SNDKc",
  feed: FEED,
  b20: B20,
  answer: 74_873_600_000n,
  updatedAt: NOW - 200_000n,
  uiMultiplier: 8n * WAD,
  newUIMultiplier: 8n * WAD,
  effectiveAt: 0n,
  ...o,
});

describe("planMirror: feed rounds", () => {
  it("copies a newer mainnet round onto the mock feed", () => {
    const { actions } = planMirror([main()], [sep()], NOW);
    expect(actions).toEqual([{ symbol: "SNDKc", kind: "feed.set", target: FEED, fn: "set", args: [75_000_000_000n, NOW - 300n] }]);
  });

  it("sends nothing when mainnet has not moved (weekend: feed closed)", () => {
    const same = sep({ answer: 75_000_000_000n, updatedAt: NOW - 300n });
    const { actions, skipped } = planMirror([main()], [same], NOW);
    expect(actions).toEqual([]);
    expect(skipped[0]!.reason).toMatch(/level/);
  });

  it("waits for the next run when the mainnet round is ahead of Sepolia time (MockFeed refuses future rounds)", () => {
    const { actions, skipped } = planMirror([main({ updatedAt: NOW + 5n })], [sep()], NOW);
    expect(actions).toEqual([]);
    expect(skipped[0]!.reason).toMatch(/ahead of Sepolia time/);
  });

  it("never rewinds a feed", () => {
    const { actions } = planMirror([main({ updatedAt: NOW - 400_000n })], [sep()], NOW);
    expect(actions).toEqual([]);
  });

  it("rejects a non-positive mainnet answer and an undeployed symbol", () => {
    expect(() => planMirror([main({ answer: 0n })], [sep()], NOW)).toThrow(/not positive/);
    expect(() => planMirror([main({ symbol: "PMc" })], [sep()], NOW)).toThrow(/not deployed/);
  });
});

describe("planMirror: multipliers", () => {
  it("applies an immediate mainnet change (NVDAc-style dividend adjustment)", () => {
    const m = main({ symbol: "NVDAc", uiMultiplier: 1_001_000_000_000_000_000n, newUIMultiplier: 1_001_000_000_000_000_000n, effectiveAt: 0n });
    const s = sep({ symbol: "NVDAc", uiMultiplier: 1_000_537_939_576_369_481n, newUIMultiplier: 1_000_537_939_576_369_481n, updatedAt: NOW - 300n });
    const { actions } = planMirror([m], [s], NOW);
    expect(actions).toEqual([{ symbol: "NVDAc", kind: "b20.setMultiplier", target: B20, fn: "setMultiplier", args: [1_001_000_000_000_000_000n] }]);
  });

  it("schedules the same change as a pending mainnet one", () => {
    const at = NOW + 86_400n;
    const { actions } = planMirror([main({ newUIMultiplier: 16n * WAD, effectiveAt: at })], [sep({ updatedAt: NOW - 300n })], NOW);
    expect(actions).toEqual([{ symbol: "SNDKc", kind: "b20.setScheduled", target: B20, fn: "setScheduled", args: [16n * WAD, at] }]);
  });

  it("levels the current value before scheduling when both differ", () => {
    const at = NOW + 86_400n;
    const { actions } = planMirror([main({ newUIMultiplier: 16n * WAD, effectiveAt: at })], [sep({ uiMultiplier: WAD, newUIMultiplier: WAD, updatedAt: NOW - 300n })], NOW);
    expect(actions.map((a) => a.kind)).toEqual(["b20.setMultiplier", "b20.setScheduled"]);
  });

  it("does not resend a change Sepolia already has pending", () => {
    const at = NOW + 86_400n;
    const pend = { newUIMultiplier: 16n * WAD, effectiveAt: at };
    const { actions } = planMirror([main(pend)], [sep({ ...pend, updatedAt: NOW - 300n })], NOW);
    expect(actions).toEqual([]);
  });

  it("SNDKc today: newUIMultiplier != 0 with a past effectiveAt is NOT pending, so no schedule is copied", () => {
    expect(isPending(main(), NOW)).toBe(false);
    const { actions } = planMirror([main()], [sep({ updatedAt: NOW - 300n })], NOW);
    expect(actions).toEqual([]);
  });

  it("leaves a Sepolia-only pending change (the replay schedule) to apply by time", () => {
    const s = sep({ uiMultiplier: WAD, newUIMultiplier: 8n * WAD, effectiveAt: NOW + 3_600n, updatedAt: NOW - 300n });
    const { actions, skipped } = planMirror([main()], [s], NOW);
    expect(actions).toEqual([]);
    expect(skipped.map((x) => x.reason)).toContain("Sepolia change pending, applies by time");
  });
});

describe("freshForSeconds", () => {
  it("counts down to the staleness limit", () => {
    expect(freshForSeconds(NOW - 300n, NOW, 259_200)).toBe(258_900n);
    expect(freshForSeconds(NOW - 300_000n, NOW, 259_200)).toBeLessThan(0n);
  });
});
