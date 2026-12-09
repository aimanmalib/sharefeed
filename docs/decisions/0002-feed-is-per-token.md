# 0002 — Coinbase stock feeds are per token; mainnet reads for the spike

- Date: 2026-12-09 (MYT)
- Status: accepted

## Context
Sharefeed publishes a share-equivalent price. Whether the Chainlink "Coinbase <TICKER>" feed is per token or per share
decides whether we divide by `uiMultiplier` or not; `lopeselio/base-stocks` left it open. SNDKc moved 1 → 8 on 20 Nov 2026,
large enough to tell the two apart. Full numbers: `docs/RESEARCH.md`, raw: `evidence/mainnet-p1.json`.

## Decision
1. Treat the feed answer as the price of one token. Share-equivalent = `answer × 1e18 / uiMultiplier` (P2 contract, P3 SDK).
   Evidence: SNDK feed 759.84 → 709.22 (× 0.933) across the 8× change; pool continuous.
2. Scheduled changes apply by time alone: the first block with `timestamp ≥ effectiveAt` reads the new multiplier and emits
   no log. Contracts must read `uiMultiplier()` live, never cache it from an event. Unscheduled changes (dividends) come in a tx
   with `UIMultiplierUpdated` and leave `effectiveAt` = 0.
3. Spike RPC: archive state on `mainnet.base.org`, logs on `base.drpc.org` then `base-rpc.publicnode.com` (403 on old logs),
   head on `base-rpc.publicnode.com`; ≥ 400 ms per host, 429 = 3 bounded waits then stop, 403 = stop (`scripts/spike/rpc.ts`).
4. The spike uses plain `fetch` + hand ABI decoding, run with Node 22 type stripping — no viem yet. P3 adds viem for the SDK.
5. Feed addresses (data, MIT source credited in NOTICE) live in `config/tokens.json` as an optional `feed` per token.
6. Blocks for a time are found by timestamp search, not a fixed block time (Base went from 2 s to sub-second blocks).

## Rollback
If a later corporate action shows the feed jumping with the multiplier, flip decision 1: `answer` is per share and the
contract returns it unchanged; the test `tests/evidence-p1.test.ts` "per TOKEN" must then be rewritten with the new recording.
