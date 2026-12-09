import { describe, expect, it } from "vitest";
import { actionWithin, isChangePending, pendingAction } from "../src/index.ts";
import { vectors } from "./vectors.ts";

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

describe("pendingAction (same fields as ShareFeed.pendingAction)", () => {
  const p = vectors.pending;
  it("matches the shared pending vectors and reports seconds left", () => {
    p.name.forEach((_: string, i: number) => {
      const state = {
        uiMultiplier: BigInt(p.uiMultiplier[i]),
        newUIMultiplier: BigInt(p.newUIMultiplier[i]),
        effectiveAt: BigInt(p.effectiveAt[i]),
      };
      const now = BigInt(p.now[i]);
      const a = pendingAction(state, now);
      expect(a.pending).toBe(p.pending[i]);
      expect(a.current).toBe(state.uiMultiplier);
      expect(a.effectiveAt).toBe(state.effectiveAt);
      expect(a.next).toBe(a.pending ? state.newUIMultiplier : state.uiMultiplier);
      expect(a.secondsUntil).toBe(a.pending ? state.effectiveAt - now : 0n);
    });
  });

  it("SNDKc one second before its change: pending, 1 s left, inside the warning window", () => {
    const a = pendingAction({ uiMultiplier: WAD, newUIMultiplier: 8n * WAD, effectiveAt: 1_795_150_800n }, 1_795_150_799n);
    expect(a).toEqual({ pending: true, current: WAD, next: 8n * WAD, effectiveAt: 1_795_150_800n, secondsUntil: 1n });
    expect(actionWithin(a, 0n)).toBe(false);
    expect(actionWithin(a, 1n)).toBe(true);
  });

  it("nothing pending is never inside a window", () => {
    const a = pendingAction({ uiMultiplier: 8n * WAD, newUIMultiplier: 8n * WAD, effectiveAt: 1_795_150_800n }, 1_796_818_700n);
    expect(a.next).toBe(8n * WAD);
    expect(actionWithin(a, 10n ** 12n)).toBe(false);
  });
});
