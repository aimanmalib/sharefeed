// Price units. The Coinbase stock feed prices one TOKEN (ADR 0002); one token can stand for several shares
// (ERC-8056 uiMultiplier, WAD). Keeping the two prices as distinct types stops the classic bug of multiplying
// where you should divide. Values are raw feed integers (feed decimals, 8 for Coinbase stock feeds).

declare const unit: unique symbol;

/** Price of one token, in the source feed's decimals. */
export type TokenPrice = bigint & { readonly [unit]: "token" };
/** Price of one underlying share, in the same decimals. */
export type SharePrice = bigint & { readonly [unit]: "share" };

/** ERC-8056 multiplier fixed point: 1e18 = one share per token. */
export const WAD = 10n ** 18n;
const INT256_MAX = 2n ** 255n - 1n;

export const tokenPrice = (raw: bigint): TokenPrice => raw as TokenPrice;
export const sharePrice = (raw: bigint): SharePrice => raw as SharePrice;

export type SharefeedErrorCode = "NonPositivePrice" | "ZeroMultiplier" | "PriceOverflow";

/** Same names as the ShareFeed contract's custom errors. */
export class SharefeedError extends Error {
  readonly code: SharefeedErrorCode;
  constructor(code: SharefeedErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "SharefeedError";
    this.code = code;
  }
}

/**
 * Share-equivalent price = tokenPrice * 1e18 / uiMultiplier, rounded down (ADR 0003).
 * Mirrors ShareFeed.toSharePrice exactly, including its errors.
 */
export function toSharePrice(price: TokenPrice, uiMultiplier: bigint): SharePrice {
  if (price <= 0n) throw new SharefeedError("NonPositivePrice", `token price ${price}`);
  if (uiMultiplier <= 0n) throw new SharefeedError("ZeroMultiplier", `multiplier ${uiMultiplier}`);
  const share = (price * WAD) / uiMultiplier;
  if (share > INT256_MAX) throw new SharefeedError("PriceOverflow", `share price above int256`);
  return share as SharePrice;
}
