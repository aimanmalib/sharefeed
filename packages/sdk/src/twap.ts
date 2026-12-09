// Offline replay of ShareTwap (contracts/src/ShareTwap.sol): same accumulator, same rounding, same errors.
// Use it to chart a window that crosses a multiplier change, or to check an on-chain consult() value.
// The accumulator integrates the TOKEN price (continuous across a change, ADR 0002); a consult converts the average
// with the multiplier in force at that moment, giving a split-adjusted TWAP in today's shares (ADR 0003).

import { toSharePrice, tokenPrice, type SharePrice, type TokenPrice } from "./units.ts";

export interface TwapSample {
  /** unix seconds, strictly increasing */
  timestamp: bigint;
  tokenPrice: TokenPrice;
  /** multiplier in force at `timestamp` */
  uiMultiplier: bigint;
}

export type TwapErrorCode = "AlreadyCheckpointed" | "OutOfOrder" | "NoCheckpoint" | "ZeroWindow" | "WindowTooLong" | "CheckpointStale";

export class TwapError extends Error {
  readonly code: TwapErrorCode;
  constructor(code: TwapErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "TwapError";
    this.code = code;
  }
}

interface Observation {
  timestamp: bigint;
  cumulative: bigint;
  price: bigint;
}

export interface TwapReplayOptions {
  /** ring buffer size, as the ShareTwap constructor (default: keep every checkpoint) */
  capacity?: number;
  /** ShareFeed.maxStaleness: consult fails when the newest checkpoint is older (default: no limit) */
  maxStalenessSeconds?: bigint;
}

export class TwapReplay {
  private readonly obs: Observation[] = [];
  private multiplier = 0n;
  private readonly capacity: number;
  private readonly maxStaleness: bigint | undefined;

  constructor(opts: TwapReplayOptions = {}) {
    this.capacity = opts.capacity ?? Number.POSITIVE_INFINITY;
    if (this.capacity < 2) throw new RangeError("capacity must be at least 2");
    this.maxStaleness = opts.maxStalenessSeconds;
  }

  /** Equivalent of ShareTwap.checkpoint() at `s.timestamp`. */
  checkpoint(s: TwapSample): void {
    const last = this.obs.at(-1);
    let cumulative = 0n;
    if (last) {
      if (s.timestamp === last.timestamp) throw new TwapError("AlreadyCheckpointed", `${s.timestamp}`);
      if (s.timestamp < last.timestamp) throw new TwapError("OutOfOrder", `${s.timestamp} < ${last.timestamp}`);
      cumulative = last.cumulative + last.price * (s.timestamp - last.timestamp);
    }
    toSharePrice(s.tokenPrice, s.uiMultiplier); // same validation as the contract's checkpoint (price > 0, m > 0)
    this.obs.push({ timestamp: s.timestamp, cumulative, price: s.tokenPrice });
    if (this.obs.length > this.capacity) this.obs.shift();
    this.multiplier = s.uiMultiplier;
  }

  /** ShareTwap.consultTokenPrice(window) as seen at time `now`. */
  consultTokenPrice(window: bigint, now: bigint): TokenPrice {
    if (window <= 0n) throw new TwapError("ZeroWindow", "window must be > 0");
    const last = this.obs.at(-1);
    if (!last) throw new TwapError("NoCheckpoint", "no checkpoint yet");
    if (now < last.timestamp) throw new TwapError("OutOfOrder", `now ${now} before last checkpoint ${last.timestamp}`);
    if (this.maxStaleness !== undefined && now - last.timestamp > this.maxStaleness) {
      throw new TwapError("CheckpointStale", `last ${last.timestamp}, now ${now}, max ${this.maxStaleness}`);
    }
    const oldest = this.obs[0]!.timestamp;
    if (window > now) throw new TwapError("WindowTooLong", `window ${window}, oldest ${oldest}`);
    const target = now - window;
    const cumNow = last.cumulative + last.price * (now - last.timestamp);
    for (let i = this.obs.length - 1; i >= 0; i--) {
      const o = this.obs[i]!;
      if (o.timestamp <= target) {
        const cumTarget = o.cumulative + o.price * (target - o.timestamp);
        return tokenPrice((cumNow - cumTarget) / window);
      }
    }
    throw new TwapError("WindowTooLong", `window ${window}, oldest ${oldest}`);
  }

  /** ShareTwap.consult(window) at `now`, using the multiplier of the newest checkpoint (or `uiMultiplier` if given). */
  consult(window: bigint, now: bigint, uiMultiplier: bigint = this.multiplier): SharePrice {
    return toSharePrice(this.consultTokenPrice(window, now), uiMultiplier);
  }
}

export interface TwapPoint {
  timestamp: bigint;
  uiMultiplier: bigint;
  tokenPrice: TokenPrice;
  /** spot share price at this sample */
  sharePrice: SharePrice;
  /** effective window used: min(window, time since first sample); 0 at the first sample */
  window: bigint;
  /** Sharefeed TWAP: token TWAP converted with today's multiplier (continuous across changes) */
  shareTwap: SharePrice;
  /** what a plain TWAP over the share-price series gives: blends old and new share units across a change */
  naiveShareTwap: SharePrice;
}

/**
 * Chart series: at each sample, the Sharefeed share TWAP next to a naive TWAP of the share-price series, over
 * `window` seconds (clipped to the history available). Samples must be in strictly increasing time order.
 */
export function replayTwap(samples: readonly TwapSample[], window: bigint): TwapPoint[] {
  if (window <= 0n) throw new TwapError("ZeroWindow", "window must be > 0");
  const sharefeed = new TwapReplay();
  const naive = new TwapReplay();
  const first = samples[0]?.timestamp ?? 0n;
  return samples.map((s) => {
    const spot = toSharePrice(s.tokenPrice, s.uiMultiplier);
    sharefeed.checkpoint(s);
    // naive series: a share price treated as if it were a token price with multiplier 1
    naive.checkpoint({ timestamp: s.timestamp, tokenPrice: tokenPrice(spot), uiMultiplier: 1n });
    const w = s.timestamp - first < window ? s.timestamp - first : window;
    if (w === 0n) return { ...s, sharePrice: spot, window: 0n, shareTwap: spot, naiveShareTwap: spot };
    return {
      ...s,
      sharePrice: spot,
      window: w,
      shareTwap: sharefeed.consult(w, s.timestamp),
      naiveShareTwap: naive.consultTokenPrice(w, s.timestamp) as bigint as SharePrice,
    };
  });
}
