import { describe, expect, it } from "vitest";
import { changeTimestamp, recordedSnapshot, twapCompare, twapSamples, twapSeries } from "../src/data.ts";
import { viewOf } from "../src/view.ts";
import { countCallers } from "../src/chain.ts";
import cfg from "../../../config/sharefeed.json";

const units = { d: "{n} d", h: "{n} h", m: "{n} min", s: "{n} s" };
const WAD = 10n ** 18n;

describe("view model", () => {
  it("share price = token answer / multiplier, rounded down, from the recorded snapshot", () => {
    const s = recordedSnapshot("SNDKc");
    const v = viewOf(s, s.at, 86400, "en", units);
    expect(v.shareRaw).toBe((s.answer! * WAD) / s.uiMultiplier);
    expect(v.multX).toBe(`×${s.uiMultiplier / WAD}`);
    expect(v.alert.key).toBe("alert.noneLast"); // SNDKc: newUIMultiplier == uiMultiplier, effectiveAt past
  });
  it("a scheduled change far away is a plain notice, within the window a hot warning", () => {
    const base = { ...recordedSnapshot("SNDKc"), uiMultiplier: WAD, newUIMultiplier: 8n * WAD, effectiveAt: 2_000_000_000 };
    expect(viewOf(base, 2_000_000_000 - 200_000, 86400, "en", units).alert).toMatchObject({ key: "alert.pending", hot: false });
    const soon = viewOf(base, 2_000_000_000 - 3600, 86400, "en", units).alert;
    expect(soon).toMatchObject({ key: "alert.soon", hot: true });
    expect(soon.vars).toMatchObject({ left: "1 h", ratio: "8" });
  });
  it("no false warning when newUIMultiplier equals the current one (SNDKc case)", () => {
    const s = { ...recordedSnapshot("SNDKc"), effectiveAt: 2_000_000_000 };
    expect(viewOf(s, 1_900_000_000, 86400, "en", units).alert.hot).toBe(false);
    expect(viewOf(s, 1_900_000_000, 86400, "en", units).alert.key).not.toBe("alert.pending");
  });
  it("a token without a recorded feed shows only the multiplier", () => {
    const v = viewOf(recordedSnapshot("JNJc"), 0, 86400, "en", units);
    expect(v.token).toBe("—");
    expect(v.share).toBe("—");
    expect(v.alert.key).toBe("alert.none");
  });
});

describe("recorded TWAP comparison", () => {
  it("naive share TWAP blends units; Sharefeed TWAP matches the contract vector", () => {
    const c = twapCompare(BigInt(cfg.web.chart.compareWindowSeconds));
    expect(c.naive).toBeGreaterThan(c.ours * 3n);
    expect(c.before / c.after).toBeGreaterThanOrEqual(7n); // the 1 -> 8 change shows in the naive series
  });
  it("chart series: same before the change; after it the naive line drifts while Sharefeed is in the new unit at once", () => {
    const w = cfg.web.chart.windowSeconds;
    const pts = twapSeries(BigInt(w), 400);
    const before = pts.filter((p) => p.t < changeTimestamp);
    expect(Math.max(...before.map((p) => Math.abs(p.naive - p.ours) / p.ours))).toBeLessThan(1e-6);
    const day = pts.find((p) => p.t >= changeTimestamp + 86400)!;
    const last = twapSamples().at(-1)!;
    const spotShare = Number(last.tokenPrice) / Number(last.uiMultiplier / 10n ** 10n); // price units of today's share
    expect(day.naive).toBeGreaterThan(day.ours * 3);
    expect(Math.abs(day.ours - spotShare) / spotShare).toBeLessThan(0.5); // same unit (prices moved), not ×8 off
  });
});

describe("checkpoint caller count", () => {
  const project = cfg.sepoliaDemo.projectWallets.map((w) => w.address);
  it("counts unique successful checkpoint callers and leaves project wallets out", () => {
    const tx = (from: string, method = "checkpoint", status = "ok") => ({ from: { hash: from }, method, status });
    const r = countCallers(
      [tx(project[0]!), tx(project[1]!.toLowerCase()), tx("0xaaa"), tx("0xAAA"), tx("0xbbb", "checkpoint", "error"), tx("0xccc", "approve"), tx("0xddd")],
      project,
    );
    expect(r).toEqual({ outside: 2, project: 2 });
  });
});
