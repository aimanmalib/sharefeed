# Research — is the Coinbase stock feed per token or per share?

Recorded 9 Dec 2026 12:18 UTC (Base mainnet head 68,141,626) by `scripts/spike/p1-mainnet.ts`. Read-only: `eth_call`,
`eth_getBlockByNumber`, `eth_getLogs` on public RPC (392 archive calls on `mainnet.base.org`, 3 log calls on `base.drpc.org`,
1 head call on `base-rpc.publicnode.com`, ≥ 400 ms apart per host). Raw values: `evidence/mainnet-p1.json`.
Tests that lock these findings offline: `tests/evidence-p1.test.ts`.

## Answer

**The Chainlink "Coinbase SNDK" feed reports the price of one TOKEN.** A share-equivalent price is
`feed answer × 1e18 / uiMultiplier` — divide, never multiply. This answers the open question in
`lopeselio/base-stocks` `docs/research.md` §Prices with an on-chain test case.

## Evidence: SNDKc, multiplier 1 → 8

| what | value |
|---|---|
| token / feed | `0xb200000000000000000000397293cb8cda9a10c5` / `0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA` (`description()` = "Coinbase SNDK", 8 decimals) |
| announced | block **59,674,150** (Thu 19 Nov 2026 21:53:25 UTC): `newUIMultiplier` = 8e18, `effectiveAt` = 1795150800; logs `0xccebf821…` (announcement), `UIMultiplierUpdated`, `0x96d64daf…`; tx `0x3f1dbf96…df65` |
| took effect | block **59,802,122** (Fri 20 Nov 2026 05:00:00 UTC = `effectiveAt`); previous block is 04:59:58 and still reads 1e18. **No logs in that block**: the change applies by time alone, 7 h 6 min after the announcement |
| last feed round before | 759.84100000 (updated Thu 19 Nov 20:47:43 UTC) |
| first feed round after | 709.21999992 (updated Fri 20 Nov 14:33:06 UTC) — **× 0.933**, not × 0.125 |
| pool (GeckoTerminal, SNDKc/USDC `0x2836e062…4e75`, hourly close, USD per token) | 721.24 (04:00 UTC) → 698.13 (05:00) → 708.35 (06:00): no 8× drop |
| feed now (head) | 685.76 per token → **85.72 per share** at multiplier 8 |

If the feed were per share it would have fallen to ≈ 95 at the first post-change update. It fell 6.7 %, in line with the
pool. Rounds +1…+4 arrived 30 s apart and step down ~0.6 % each, so a reader that samples once a day sees the move in one step.

What this means for a naive integrator: a TWAP of the *token* price is fine across this change, but any value that
treats the feed as a *share* price (or multiplies by the multiplier) is 8× wrong after 20 Nov. Sharefeed's share-equivalent
feed divides by `uiMultiplier`, so its own answer drops 8× at block 59,802,122 by design — which is why the Sharefeed TWAP
(P2) must accumulate across the change continuously instead of averaging two different units.

## NVDAc, multiplier 1 → 1.000537939576369481 (dividend)

Change at block **52,041,960** (Thu 1 Oct 2026 16:47:47 UTC) in a transaction (`0x7aef5d12…ddcd`) with logs
`0xccebf821…`, `MultiplierUpdated`, `UIMultiplierUpdated`, `0x96d64daf…` and three Transfer logs (holder topics not
recorded). `effectiveAt` stayed 0: not scheduled. The 0.054 % step is smaller than feed noise (230.25 → 231.42 an hour
later), so NVDAc cannot tell per-token from per-share on its own; SNDKc can. Same block as Pegang ADR 0001 found.

## Pending-change rule

Pending ⇔ `effectiveAt > now` **and** `newUIMultiplier != uiMultiplier`. On SNDKc: pending from block 59,674,150 to
59,802,121; at head it reads 8e18 / 8e18 with `effectiveAt` in the past — `newUIMultiplier != 0` would still say
"pending". At head none of NVDAc, SNDKc, JNJc, PMc has a pending change.

## Other measurements

- Base block time is not constant: ~2 s per block in October, sub-second by November (several blocks share one timestamp).
  Anything that turns time into blocks must search by timestamp (`lastBlockAtOrBefore` in `scripts/spike/rpc.ts`).
- `base-rpc.publicnode.com` answered HTTP 403 to an old single-block `eth_getLogs`; `base.drpc.org` served it. Host order is
  `config/sharefeed.json` `rpc.baseMainnet.logs`.
- Hourly pool candles for NVDAc around 1 Oct were empty on GeckoTerminal (history window); SNDKc's were present.

Links: [SNDKc change block](https://basescan.org/block/59802122) · [SNDKc announcement block](https://basescan.org/block/59674150) ·
[NVDAc change block](https://basescan.org/block/52041960) · [SNDK feed](https://basescan.org/address/0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA).
