import { describe, expect, it } from "vitest";
import { TwapError, TwapReplay, replayTwap, tokenPrice, toSharePrice, type TwapSample } from "../src/index.ts";
import { big, vectors } from "./vectors.ts";

const t = vectors.twapSndkc;
const samples: TwapSample[] = t.timestamp.map((ts: string, i: number) => ({
  timestamp: BigInt(ts),
  tokenPrice: tokenPrice(BigInt(t.answer[i])),
  uiMultiplier: BigInt(t.uiMultiplier[i]),
}));
const change = BigInt(t.changeTimestamp);
const last = samples.at(-1)!.timestamp;
const STALE = 259_200n; // config/sharefeed.json feed.maxStalenessSeconds (checked in tests/config.test.ts)

const replay = (capacity?: number) => {
  const r = new TwapReplay({ ...(capacity === undefined ? {} : { capacity }), maxStalenessSeconds: STALE });
  samples.forEach((s) => r.checkpoint(s));
  return r;
};
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as TwapError).code;
  }
  return "none";
};

describe("TwapReplay = ShareTwap", () => {
  const c = t.consult;
  it("gives the shared consult vectors (forge asserts the same numbers)", () => {
    const r = replay(Number(c.capacity));
    const w = big(c.window);
    expect(w.length).toBeGreaterThan(0);
    w.forEach((win, i) => {
      expect(r.consultTokenPrice(win, last)).toBe(BigInt(c.expectedToken[i]));
      expect(r.consult(win, last)).toBe(BigInt(c.expectedShare[i]));
    });
    expect(code(() => r.consult(BigInt(c.windowTooLong), last))).toBe("WindowTooLong");
  });

  it("forgets checkpoints beyond the ring capacity", () => {
    expect(code(() => replay(8).consult(big(c.window).at(-1)!, last))).toBe("WindowTooLong");
    expect(code(() => replay(8).consult(7200n, last))).toBe("none");
  });

  it("named errors: no checkpoint, zero window, duplicate second, stale", () => {
    const r = new TwapReplay({ maxStalenessSeconds: STALE });
    expect(code(() => r.consult(1n, 100n))).toBe("NoCheckpoint");
    r.checkpoint(samples[0]!);
    expect(code(() => r.consult(0n, samples[0]!.timestamp))).toBe("ZeroWindow");
    expect(code(() => r.checkpoint(samples[0]!))).toBe("AlreadyCheckpointed");
    expect(code(() => r.consult(1n, samples[0]!.timestamp + STALE + 1n))).toBe("CheckpointStale");
    expect(code(() => r.consult(1n, samples[0]!.timestamp + STALE))).toBe("none");
    expect(() => new TwapReplay({ capacity: 1 })).toThrow(RangeError);
  });

  it("across SNDKc 1→8 the share TWAP stays within 1 % of spot", () => {
    const r = new TwapReplay();
    for (const s of samples) {
      r.checkpoint(s);
      if (s.timestamp === change + 3600n) break;
    }
    const spot = toSharePrice(samples.find((s) => s.timestamp === change + 3600n)!.tokenPrice, 8n * 10n ** 18n);
    const twap = r.consult(7200n, change + 3600n);
    const diff = twap > spot ? twap - spot : spot - twap;
    expect(diff * 100n).toBeLessThan(spot);
  });
});

describe("replayTwap chart series", () => {
  const series = replayTwap(samples, 7200n);
  const at = series.find((p) => p.timestamp === change + 3600n)!;

  it("one point per sample, first point = spot", () => {
    expect(series).toHaveLength(samples.length);
    expect(series[0]!.window).toBe(0n);
    expect(series[0]!.shareTwap).toBe(series[0]!.sharePrice);
  });

  it("the naive share TWAP blends old and new share units (> 300 % off), Sharefeed does not", () => {
    expect(at.window).toBe(7200n);
    expect(at.naiveShareTwap * 100n).toBeGreaterThan(at.sharePrice * 400n);
    expect((at.shareTwap - at.sharePrice) * 100n).toBeLessThan(at.sharePrice);
  });

  it("clips the window to the history available", () => {
    const wide = replayTwap(samples, 10n ** 9n);
    expect(wide[1]!.window).toBe(samples[1]!.timestamp - samples[0]!.timestamp);
    expect(series[1]!.window).toBe(7200n);
    expect(replayTwap(samples, 10n ** 9n).at(-1)!.window).toBe(last - samples[0]!.timestamp);
  });

  it("rejects a zero window and out-of-order samples", () => {
    expect(code(() => replayTwap(samples, 0n))).toBe("ZeroWindow");
    expect(code(() => replayTwap([samples[1]!, samples[0]!], 60n))).toBe("OutOfOrder");
  });
});
