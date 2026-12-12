# @sharefeed/sdk

TypeScript helpers for share-equivalent prices of ERC-8056 tokenized stocks (Coinbase B20 on Base). Same rules and
rounding as the Sharefeed contracts; shared test vectors (`evidence/vectors.json`) are asserted by both forge and vitest.

Not published to npm (`"private": true`). Install the tarball attached to GitHub release v0.1.0:

```sh
npm i https://github.com/aimanmalib/sharefeed/releases/download/v0.1.0/sharefeed-sdk-0.1.0.tgz
```

## What it does

| Export | What |
|---|---|
| `toSharePrice(tokenPrice, uiMultiplier)` | `tokenPrice × 1e18 / uiMultiplier`, rounded down; bigint only. Throws `SharefeedError` with the contract's error names. |
| `TokenPrice`, `SharePrice` | Distinct branded bigint types, so a token price cannot be passed where a share price is expected. |
| `pendingAction(state, now)` | Same fields as `ShareFeed.pendingAction()`. Pending ⇔ `effectiveAt > now` AND `newUIMultiplier != uiMultiplier`. |
| `actionWithin(action, window)` | True when a scheduled change applies within `window` seconds. |
| `readToken(client, token)` | `uiMultiplier`, `newUIMultiplier`, `effectiveAt` in one Multicall3 request (viem). |
| `readShareFeed(client, feed)` | Share price, token price, pending change and config of a deployed ShareFeed in one request. Price reads carry the revert name (e.g. `StalePrice`) instead of throwing. |
| `TwapReplay`, `replayTwap(samples, window)` | Offline replay of `ShareTwap`: same accumulator, rounding and errors; chart series with the Sharefeed TWAP next to a naive share-price TWAP. |

```ts
import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { pendingAction, readToken, toSharePrice, tokenPrice } from "@sharefeed/sdk";

const client = createPublicClient({ chain: base, transport: http() });
const sndk = await readToken(client, "0xb200000000000000000000397293cb8cda9a10c5");
const share = toSharePrice(tokenPrice(68_576_000_000n), sndk.uiMultiplier); // 8 decimals → 85.72
const action = pendingAction(sndk, BigInt(Math.floor(Date.now() / 1000)));
```

The price feed answer is per TOKEN (measured on SNDKc 1 → 8, `docs/decisions/0002-feed-is-per-token.md`): divide by
the multiplier, never multiply. Not investment advice; no trading functions.
