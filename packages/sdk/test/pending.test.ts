import { describe, expect, it } from "vitest";
import { isChangePending } from "../src/index.ts";

const WAD = 10n ** 18n;

describe("isChangePending", () => {
  it("SNDKc after its 1→8 change: newUIMultiplier is set but nothing is pending", () => {
    // Shape measured on Base mainnet (9 Dec 2026): both multipliers 8e18, effectiveAt in the past.
    const state = { uiMultiplier: 8n * WAD, newUIMultiplier: 8n * WAD, effectiveAt: 1_795_150_800n };
    expect(isChangePending(state, 1_795_150_801n)).toBe(false);
  });

  it("future effectiveAt with a different multiplier is pending", () => {
    expect(isChangePending({ uiMultiplier: WAD, newUIMultiplier: 8n * WAD, effectiveAt: 2_000n }, 1_000n)).toBe(true);
  });

  it("becomes not pending at the effectiveAt second", () => {
    expect(isChangePending({ uiMultiplier: WAD, newUIMultiplier: 8n * WAD, effectiveAt: 1_000n }, 1_000n)).toBe(false);
  });

  it("future effectiveAt with the same multiplier is not pending", () => {
    expect(isChangePending({ uiMultiplier: WAD, newUIMultiplier: WAD, effectiveAt: 2_000n }, 1_000n)).toBe(false);
  });
});
