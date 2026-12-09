// Pure planning for the Base Sepolia mirror refresh (P4b, ADR 0007). No I/O: the runner (deploy-sepolia.ts mirror)
// reads Base mainnet and the Sepolia mocks, this module decides which mirror-wallet calls bring Sepolia level with
// mainnet. Calls are only planned when mainnet moved, so a weekend run (feed closed) sends nothing.
import type { Hex } from "./sepolia-plan.ts";

/** One mirrored token as read on Base mainnet (feed latest round + ERC-8056 multiplier state). */
export interface MainnetToken {
  symbol: string;
  answer: bigint;
  updatedAt: bigint;
  uiMultiplier: bigint;
  newUIMultiplier: bigint;
  effectiveAt: bigint;
}

/** The same token as read on the Sepolia mocks (MockFeed latest round + MockB20 multiplier state). */
export interface SepoliaToken {
  symbol: string;
  feed: Hex;
  b20: Hex;
  answer: bigint;
  updatedAt: bigint;
  uiMultiplier: bigint;
  newUIMultiplier: bigint;
  effectiveAt: bigint;
}

export type MirrorAction =
  | { symbol: string; kind: "feed.set"; target: Hex; fn: "set"; args: [bigint, bigint] }
  | { symbol: string; kind: "b20.setMultiplier"; target: Hex; fn: "setMultiplier"; args: [bigint] }
  | { symbol: string; kind: "b20.setScheduled"; target: Hex; fn: "setScheduled"; args: [bigint, bigint] };

export interface MirrorSkip {
  symbol: string;
  reason: string;
}

/** Pending change rule (docs/RESEARCH.md): effectiveAt in the future AND a different next multiplier. */
export function isPending(t: { uiMultiplier: bigint; newUIMultiplier: bigint; effectiveAt: bigint }, now: bigint): boolean {
  return t.effectiveAt > now && t.newUIMultiplier !== t.uiMultiplier;
}

/**
 * Calls that copy mainnet onto Sepolia. `now` is the Sepolia head timestamp (MockFeed.set refuses a future updatedAt
 * and MockB20.setScheduled a past effectiveAt, both against Sepolia time). Per token:
 * - feed: a new round only when the mainnet round is newer than the Sepolia one and not ahead of Sepolia time;
 * - multiplier: when mainnet has a pending change, schedule the same change (after levelling the current value);
 *   otherwise apply the mainnet value now if it differs. A change Sepolia already has pending is left to apply by time.
 */
export function planMirror(mainnet: readonly MainnetToken[], sepolia: readonly SepoliaToken[], now: bigint): { actions: MirrorAction[]; skipped: MirrorSkip[] } {
  const actions: MirrorAction[] = [];
  const skipped: MirrorSkip[] = [];
  for (const m of mainnet) {
    const s = sepolia.find((x) => x.symbol === m.symbol);
    if (!s) throw new Error(`planMirror: ${m.symbol} is not deployed on Sepolia`);
    if (m.answer <= 0n) throw new Error(`planMirror: ${m.symbol} mainnet answer is not positive`);
    if (m.uiMultiplier === 0n) throw new Error(`planMirror: ${m.symbol} mainnet multiplier is zero`);

    const mainPending = isPending(m, now);
    const sepPending = isPending(s, now);
    if (mainPending) {
      if (s.uiMultiplier !== m.uiMultiplier) actions.push({ symbol: m.symbol, kind: "b20.setMultiplier", target: s.b20, fn: "setMultiplier", args: [m.uiMultiplier] });
      if (!sepPending || s.newUIMultiplier !== m.newUIMultiplier || s.effectiveAt !== m.effectiveAt) {
        actions.push({ symbol: m.symbol, kind: "b20.setScheduled", target: s.b20, fn: "setScheduled", args: [m.newUIMultiplier, m.effectiveAt] });
      }
    } else if (sepPending) {
      skipped.push({ symbol: m.symbol, reason: "Sepolia change pending, applies by time" });
    } else if (s.uiMultiplier !== m.uiMultiplier) {
      actions.push({ symbol: m.symbol, kind: "b20.setMultiplier", target: s.b20, fn: "setMultiplier", args: [m.uiMultiplier] });
    }

    if (m.updatedAt > now) skipped.push({ symbol: m.symbol, reason: `mainnet round ${m.updatedAt} is ahead of Sepolia time ${now}; next run` });
    else if (m.updatedAt > s.updatedAt) actions.push({ symbol: m.symbol, kind: "feed.set", target: s.feed, fn: "set", args: [m.answer, m.updatedAt] });
    else skipped.push({ symbol: m.symbol, reason: m.updatedAt === s.updatedAt ? "feed already level with mainnet" : "Sepolia feed newer than mainnet" });
  }
  return { actions, skipped };
}

/** Seconds a share feed stays fresh after `updatedAt` (negative = already stale) at time `now`. */
export function freshForSeconds(updatedAt: bigint, now: bigint, maxStalenessSeconds: number): bigint {
  return updatedAt + BigInt(maxStalenessSeconds) - now;
}
