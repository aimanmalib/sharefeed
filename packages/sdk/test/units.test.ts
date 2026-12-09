import { describe, expect, it } from "vitest";
import { SharefeedError, WAD, toSharePrice, tokenPrice, type SharePrice, type TokenPrice } from "../src/index.ts";
import { big, vectors } from "./vectors.ts";

describe("toSharePrice", () => {
  const sp = vectors.sharePrice;
  it("gives the shared vector value for every row (same file as forge)", () => {
    const a = big(sp.answer), m = big(sp.uiMultiplier), e = big(sp.expected);
    expect(a.length).toBeGreaterThan(0);
    a.forEach((x, i) => expect(toSharePrice(tokenPrice(x), m[i]!)).toBe(e[i]));
  });

  it("divides by the multiplier (SNDKc 1→8: one eighth), never multiplies", () => {
    const p = tokenPrice(75_984_100_000n);
    expect(toSharePrice(p, 8n * WAD)).toBe(9_498_012_500n);
    expect(toSharePrice(p, WAD)).toBe(p);
  });

  it("rounds down", () => {
    expect(toSharePrice(tokenPrice(10n), 3n * WAD)).toBe(3n);
  });

  it("throws the contract's named errors", () => {
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as SharefeedError).code;
      }
      return "none";
    };
    expect(code(() => toSharePrice(tokenPrice(0n), WAD))).toBe("NonPositivePrice");
    expect(code(() => toSharePrice(tokenPrice(-5n), WAD))).toBe("NonPositivePrice");
    expect(code(() => toSharePrice(tokenPrice(1n), 0n))).toBe("ZeroMultiplier");
    expect(code(() => toSharePrice(tokenPrice(2n ** 255n), WAD))).toBe("PriceOverflow");
    expect(code(() => toSharePrice(tokenPrice(2n ** 255n - 1n), WAD))).toBe("none");
  });

  it("keeps token and share prices apart at compile time", () => {
    const t: TokenPrice = tokenPrice(1n);
    // @ts-expect-error a share price is not a token price
    const s: SharePrice = t;
    // @ts-expect-error a plain bigint is neither
    toSharePrice(5n, WAD);
    expect(s).toBe(1n);
  });
});
