// Values the page shows before (or without) a live read: derived from the recorded mainnet evidence, never typed in.
import { replayTwap, toSharePrice, tokenPrice, TwapReplay, type TwapSample } from "@sharefeed/sdk";
import cfg from "../../../config/sharefeed.json";
import tokens from "../../../config/tokens.json";
import p1 from "../../../evidence/mainnet-p1.json";
import vectors from "../../../evidence/vectors.json";
import deployment from "../../../deployments/base-sepolia.json";

export { cfg, tokens, deployment };
export type Address = `0x${string}`;

export interface TokenSnapshot {
  symbol: string;
  ticker: string;
  address: Address;
  feed?: Address;
  feedDecimals: number;
  answer?: bigint;
  updatedAt?: number;
  uiMultiplier: bigint;
  newUIMultiplier: bigint;
  effectiveAt: number;
  lastChange?: { at: number; from: bigint; to: bigint };
  block: number;
  at: number;
  live: boolean;
}

/** Recorded snapshot (P1 evidence) for one configured token. Tokens without a recorded feed carry only the multiplier. */
export function recordedSnapshot(symbol: string): TokenSnapshot {
  const t = tokens.tokens.find((x) => x.symbol === symbol);
  if (!t) throw new Error(`unknown token ${symbol}`);
  const rec = p1.tokens.find((x) => x.symbol === symbol);
  const pend = p1.pendingCheck.find((x) => x.symbol === symbol);
  if (!pend) throw new Error(`no recorded multiplier for ${symbol}`);
  return {
    symbol,
    ticker: t.ticker,
    address: t.address as Address,
    ...("feed" in t && t.feed ? { feed: t.feed as Address } : {}),
    feedDecimals: rec?.feed.decimals ?? cfg.b20.tokenDecimals,
    ...(rec ? { answer: BigInt(rec.headRound.answer), updatedAt: rec.headRound.updatedAt } : {}),
    uiMultiplier: BigInt(pend.uiMultiplier),
    newUIMultiplier: BigInt(pend.newUIMultiplier),
    effectiveAt: pend.effectiveAt,
    ...(rec
      ? { lastChange: { at: rec.change.timestamp, from: BigInt(rec.change.uiMultiplierBefore), to: BigInt(rec.change.uiMultiplierAfter) } }
      : {}),
    block: p1.head.block,
    at: p1.head.timestamp,
    live: false,
  };
}

export const recordedAt = Math.floor(Date.parse(p1.recordedAt) / 1000);

/** The recorded SNDKc samples around its 1 -> 8 change. */
export function twapSamples(): TwapSample[] {
  const v = vectors.twapSndkc;
  return v.timestamp.map((ts, i) => ({
    timestamp: BigInt(ts),
    tokenPrice: tokenPrice(BigInt(v.answer[i]!)),
    uiMultiplier: BigInt(v.uiMultiplier[i]!),
  }));
}
export const changeTimestamp = Number(vectors.twapSndkc.changeTimestamp);

/** Headline comparison at the last sample over `window` seconds: naive share TWAP vs Sharefeed share TWAP. */
export function twapCompare(window: bigint) {
  const samples = twapSamples();
  const last = samples.at(-1)!;
  const point = replayTwap(samples, window).at(-1)!;
  const before = samples.filter((s) => Number(s.timestamp) < changeTimestamp).at(-1)!;
  const after = samples.find((s) => Number(s.timestamp) >= changeTimestamp)!;
  return {
    naive: point.naiveShareTwap as bigint,
    ours: point.shareTwap as bigint,
    window: point.window,
    before: toSharePrice(before.tokenPrice, before.uiMultiplier) as bigint,
    after: toSharePrice(after.tokenPrice, after.uiMultiplier) as bigint,
    last,
  };
}

export interface ChartPoint {
  t: number;
  naive: number;
  ours: number;
}

/**
 * Rolling share TWAP over `window` seconds, evaluated every `step` seconds between the first and last sample, as the
 * contract would answer at each moment (only checkpoints up to that moment). Numbers are in price units for drawing.
 */
export function twapSeries(window: bigint, steps = 160, decimals = cfg.b20.tokenDecimals): ChartPoint[] {
  const samples = twapSamples();
  const first = samples[0]!.timestamp;
  const lastT = samples.at(-1)!.timestamp;
  const ours = new TwapReplay();
  const naive = new TwapReplay();
  const scale = 10 ** decimals;
  const out: ChartPoint[] = [];
  let i = 0;
  for (let k = 1; k <= steps; k++) {
    const now = first + ((lastT - first) * BigInt(k)) / BigInt(steps);
    while (i < samples.length && samples[i]!.timestamp <= now) {
      const s = samples[i]!;
      ours.checkpoint(s);
      naive.checkpoint({ timestamp: s.timestamp, tokenPrice: tokenPrice(toSharePrice(s.tokenPrice, s.uiMultiplier)), uiMultiplier: 1n });
      i++;
    }
    const w = now - first < window ? now - first : window;
    if (w <= 0n) continue;
    out.push({
      t: Number(now),
      ours: Number(ours.consult(w, now)) / scale,
      naive: Number(naive.consultTokenPrice(w, now)) / scale,
    });
  }
  return out;
}

/** Token price samples for the hero ribbon, in price units. */
export function ribbonSamples(decimals = cfg.b20.tokenDecimals): { t: number; p: number }[] {
  return twapSamples().map((s) => ({ t: Number(s.timestamp), p: Number(s.tokenPrice) / 10 ** decimals }));
}
