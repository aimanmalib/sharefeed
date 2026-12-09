import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const cfg = JSON.parse(readFileSync(new URL("../config/sharefeed.json", import.meta.url), "utf8"));

describe("config/sharefeed.json shape", () => {
  it("has positive alert window, staleness limit and RPC spacing", () => {
    for (const v of [cfg.alerts.warningWindowSeconds, cfg.feed.maxStalenessSeconds, cfg.rpc.minIntervalMs]) {
      expect(Number.isInteger(v) && v > 0).toBe(true);
    }
  });

  it("names Base mainnet and Base Sepolia RPC hosts over https", () => {
    expect(cfg.rpc.baseMainnet.chainId).toBe(8453);
    expect(cfg.rpc.baseSepolia.chainId).toBe(84532);
    for (const net of [cfg.rpc.baseMainnet, cfg.rpc.baseSepolia]) {
      for (const u of [net.primary, ...net.fallbacks]) expect(u).toMatch(/^https:\/\//);
    }
  });

  it("has 4-byte selectors and a 32-byte topic", () => {
    for (const s of Object.values(cfg.selectors)) expect(s).toMatch(/^0x[0-9a-f]{8}$/);
    expect(cfg.topics.UIMultiplierUpdated).toMatch(/^0x[0-9a-f]{64}$/);
  });
});
