import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTokenList } from "../src/index.ts";

const repoTokens = JSON.parse(readFileSync(new URL("../../../config/tokens.json", import.meta.url), "utf8"));

describe("parseTokenList", () => {
  it("accepts the repo token list (shape only, not the owner's choice of tokens)", () => {
    const list = parseTokenList(repoTokens);
    expect(list.tokens.length).toBeGreaterThan(0);
    for (const t of list.tokens) expect(t.address).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("rejects a bad address", () => {
    expect(() => parseTokenList({ chainId: 8453, tokens: [{ symbol: "X", ticker: "X", address: "0x12" }] })).toThrow(/address/);
  });

  it("keeps an optional feed address and rejects a bad one", () => {
    const address = "0xb200000000000000000000397293cb8cda9a10c5";
    const feed = "0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA";
    expect(parseTokenList({ chainId: 8453, tokens: [{ symbol: "A", ticker: "A", address, feed }] }).tokens[0]?.feed).toBe(feed);
    expect(parseTokenList({ chainId: 8453, tokens: [{ symbol: "A", ticker: "A", address }] }).tokens[0]?.feed).toBeUndefined();
    expect(() => parseTokenList({ chainId: 8453, tokens: [{ symbol: "A", ticker: "A", address, feed: "0x1" }] })).toThrow(/feed/);
  });

  it("rejects duplicates regardless of case", () => {
    const a = "0xb200000000000000000000397293cb8cda9a10c5";
    const tokens = [
      { symbol: "A", ticker: "A", address: a },
      { symbol: "B", ticker: "B", address: a.toUpperCase().replace("0X", "0x") },
    ];
    expect(() => parseTokenList({ chainId: 8453, tokens })).toThrow(/duplicated/);
  });

  it("rejects an empty list and a missing chainId", () => {
    expect(() => parseTokenList({ chainId: 8453, tokens: [] })).toThrow(/non-empty/);
    expect(() => parseTokenList({ tokens: [] })).toThrow(/chainId/);
  });
});
