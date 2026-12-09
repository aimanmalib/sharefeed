# 0008 — Demo site: static Vite page, live reads from the browser, offline tests

- Date: 2026-12-10 (MYT)
- Status: accepted

## Context
P5 needs a public demo in EN + BM. The owner approved direction A ("The split", mockup `d779ef1`, flag answered
9 Dec). Base mainnet must be read only, from public RPC within the project limits (≤ 1 request / 400 ms per host,
429 = bounded wait then stop, 403 = stop). Tests run offline on Depot CI. The checkpoint count must leave out the
project's own wallets (Rule §13).

## Decision
- `apps/web`: Vite 8 static build, no server. Text from `config/i18n/{en,ms}.json`; values from `config/sharefeed.json`
  (`web` block), `config/tokens.json`, `deployments/base-sepolia.json`; recorded numbers from `evidence/` (never typed in).
- Reads use the SDK (`readToken`, `readShareFeed`) over a viem client whose transport is `src/rpc.ts`: per-host
  serial queue with `rpc.minIntervalMs` spacing, 429 retried `rpc.max429Retries` times then the host is dropped, 403
  drops the host, node errors (reverts) are returned without trying another host.
- If mainnet does not answer, the page keeps showing the recorded P1 values and says so.
- TWAP chart = `twapSeries()` replay of the recorded SNDKc rounds with the SDK `TwapReplay` (same arithmetic as
  `ShareTwap`). The Sharefeed line switches to the new share unit at the change instant; the naive line drifts for a
  whole window. Numbers round down like the contract (96.89, not 96.90 as the mockup showed).
- `checkpoint()` button: the visitor's own injected wallet, Base Sepolia only, no value, no relayer, no reward.
- Caller count: Blockscout v2 transaction list of each TWAP contract, successful `checkpoint` calls, unique senders,
  minus `sepoliaDemo.projectWallets` (listed on the page).
- Gate: `scripts/gerbang-ujian.sh` builds the site and runs Playwright (WebKit iPhone 13, WebKit 320 px, Chromium 1440)
  with every external request refused; it fails when Playwright collects zero tests.

## Rollback
The site is self-contained in `apps/web` + `e2e/` + `playwright.config.ts`; removing them and the gate step restores the
P4b state. Mockups A/B/C remain in history at `d779ef1`.
