// Offline tests for the Base Sepolia deployment plan (scripts/chain/sepolia-plan.ts, ADR 0005). Mirror values here are
// a frozen fixture, not live prices; config is checked for SHAPE (roles, links between sections), not owner values.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getAddress } from "viem";
import {
  builderSuffix,
  endsWithSuffix,
  expectedSharePrice,
  planDeployment,
  resolveArgs,
  withSuffix,
  type DemoConfig,
  type MirrorValue,
} from "../scripts/chain/sepolia-plan.ts";

const cfg = JSON.parse(readFileSync(new URL("../config/sharefeed.json", import.meta.url), "utf8"));
const tokens = JSON.parse(readFileSync(new URL("../config/tokens.json", import.meta.url), "utf8"));
const MARKER = "80218021802180218021802180218021";
const MIRROR = "0x00000000000000000000000000000000000000aa";
const NOW = 1_796_821_858n;

const demo: DemoConfig = {
  maxStalenessSeconds: 259_200,
  guardWindowSeconds: 86_400,
  twapCapacity: 64,
  mirrorTokens: ["NVDAc", "SNDKc"],
  replay: { symbol: "SNDKc-replay", feedOf: "SNDKc", fromMultiplier: "1000000000000000000", toMultiplier: "8000000000000000000", leadSeconds: 172_800 },
  checkpoints: { symbol: "SNDKc-replay", count: 2 },
};
const values: MirrorValue[] = [
  { symbol: "NVDAc", uiMultiplier: 1_000_537_939_576_369_481n, feed: { decimals: 8, description: "Coinbase NVDA", answer: 13_241_119_092n, updatedAt: NOW - 600n } },
  { symbol: "SNDKc", uiMultiplier: 8n * 10n ** 18n, feed: { decimals: 8, description: "Coinbase SNDK", answer: 70_128_000_000n, updatedAt: NOW - 600n } },
];

describe("builder-code suffix (ERC-8021 schema 0)", () => {
  it("is code bytes, one length byte, schema 0x00, then the 16-byte marker", () => {
    const s = builderSuffix(["bc_bhch2dwq"]);
    const code = Buffer.from("bc_bhch2dwq").toString("hex");
    expect(s).toBe(`0x${code}0b00${MARKER}`);
  });

  it("joins several codes with a comma and refuses none", () => {
    const s = builderSuffix(["a", "b"]);
    expect(s.startsWith(`0x${Buffer.from("a,b").toString("hex")}03`)).toBe(true);
    expect(() => builderSuffix([])).toThrow(/no builder code/);
  });

  it("is appended after calldata and detected in any case", () => {
    const s = builderSuffix(["bc_bhch2dwq"]);
    const data = withSuffix("0xabcdef", s);
    expect(data).toBe(`0xabcdef${s.slice(2)}`);
    expect(endsWithSuffix(data.toUpperCase().replace("0X", "0x"), s)).toBe(true);
    expect(endsWithSuffix("0xabcdef", s)).toBe(false);
  });
});

describe("planDeployment", () => {
  const steps = planDeployment(demo, values, MIRROR, NOW);
  const ids = steps.map((s) => s.id);

  it("creates feed, token, ShareFeed and ShareTwap per mirrored token, then the replay trio, then the mirror calls", () => {
    expect(ids).toEqual([
      "NVDAc.feed", "NVDAc.token", "NVDAc.shareFeed", "NVDAc.twap",
      "SNDKc.feed", "SNDKc.token", "SNDKc.shareFeed", "SNDKc.twap",
      "SNDKc-replay.token", "SNDKc-replay.shareFeed", "SNDKc-replay.twap",
      "NVDAc.feed.set", "SNDKc.feed.set", "SNDKc-replay.token.setScheduled",
      "SNDKc-replay.twap.checkpoint.1", "SNDKc-replay.twap.checkpoint.2",
    ]);
  });

  it("only references steps that come earlier, so a rerun can resume in order", () => {
    const seen = new Set<string>();
    for (const s of steps) {
      for (const a of s.args) if (typeof a === "object") expect(seen.has(a.ref)).toBe(true);
      if (s.kind === "call") expect(seen.has(s.target)).toBe(true);
      seen.add(s.id);
    }
  });

  it("deploys from the deployer and calls the mocks from the mirror wallet only", () => {
    for (const s of steps) expect(s.from).toBe(s.kind === "create" ? "deployer" : "cermin");
    const tok = steps.find((s) => s.id === "SNDKc.token")!;
    expect(tok.args).toEqual([MIRROR, "SNDKc", 8n * 10n ** 18n]);
  });

  it("passes staleness, guard window and capacity from config to the contracts", () => {
    const sf = steps.find((s) => s.id === "NVDAc.shareFeed")!;
    expect(sf.args).toEqual([{ ref: "NVDAc.feed" }, { ref: "NVDAc.token" }, 259_200, 86_400, "NVDAc"]);
    expect(steps.find((s) => s.id === "NVDAc.twap")!.args).toEqual([{ ref: "NVDAc.shareFeed" }, 64]);
  });

  it("runs the replay token on the SNDKc feed at 1x and schedules 8x leadSeconds later", () => {
    expect(steps.find((s) => s.id === "SNDKc-replay.shareFeed")!.args[0]).toEqual({ ref: "SNDKc.feed" });
    expect(steps.find((s) => s.id === "SNDKc-replay.token")!.args[2]).toBe(10n ** 18n);
    expect(steps.find((s) => s.id === "SNDKc-replay.token.setScheduled")!.args).toEqual([8n * 10n ** 18n, NOW + 172_800n]);
  });

  it("copies the mainnet answer and its update time", () => {
    expect(steps.find((s) => s.id === "SNDKc.feed.set")!.args).toEqual([70_128_000_000n, NOW - 600n]);
  });

  it("refuses missing values, an unmirrored replay feed, non-positive answers and future timestamps", () => {
    expect(() => planDeployment(demo, values.slice(0, 1), MIRROR, NOW)).toThrow(/no mainnet value for SNDKc/);
    expect(() => planDeployment({ ...demo, replay: { ...demo.replay, feedOf: "JNJc" } }, values, MIRROR, NOW)).toThrow(/not mirrored/);
    const bad = (feed: Partial<MirrorValue["feed"]>) => [values[0]!, { ...values[1]!, feed: { ...values[1]!.feed, ...feed } }];
    expect(() => planDeployment(demo, bad({ answer: 0n }), MIRROR, NOW)).toThrow(/not positive/);
    expect(() => planDeployment(demo, bad({ updatedAt: NOW + 1n }), MIRROR, NOW)).toThrow(/future/);
  });
});

describe("resolveArgs and expectedSharePrice", () => {
  it("replaces references with created addresses and refuses undeployed ones", () => {
    expect(resolveArgs([{ ref: "a" }, 5n, "x"], { a: "0x01" })).toEqual(["0x01", 5n, "x"]);
    expect(() => resolveArgs([{ ref: "b" }], {})).toThrow(/b is not deployed/);
  });

  it("divides by the multiplier and rounds down (SNDKc 8x)", () => {
    expect(expectedSharePrice(70_128_000_000n, 8n * 10n ** 18n)).toBe(8_766_000_000n);
    expect(expectedSharePrice(13_241_119_092n, 1_000_537_939_576_369_481n)).toBe(13_233_999_999n);
    expect(() => expectedSharePrice(1n, 0n)).toThrow(/zero multiplier/);
  });
});

describe("config/sharefeed.json sepoliaDemo", () => {
  const d = cfg.sepoliaDemo;
  it("lists the deployer and mirror project wallets with checksummed addresses", () => {
    expect(d.projectWallets.map((w: { role: string }) => w.role).sort()).toEqual(["cermin", "deployer"]);
    for (const w of d.projectWallets) expect(getAddress(w.address)).toBe(w.address);
  });

  it("registers the builder code to the deployer wallet", () => {
    const deployer = d.projectWallets.find((w: { role: string }) => w.role === "deployer");
    expect(d.builderCode.wallet.toLowerCase()).toBe(deployer.address.toLowerCase());
    expect(d.builderCode.code).toMatch(/^bc_[a-z0-9]+$/);
  });

  it("mirrors only tokens with a documented mainnet feed, and the replay uses one of them", () => {
    for (const sym of d.mirrorTokens) expect(tokens.tokens.find((t: { symbol: string }) => t.symbol === sym)?.feed).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(d.mirrorTokens).toContain(d.replay.feedOf);
    expect(BigInt(d.replay.toMultiplier)).not.toBe(BigInt(d.replay.fromMultiplier));
  });
});
