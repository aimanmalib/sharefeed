# 0005 — Base Sepolia demo deployment (P4)

- Date: 2026-12-09 (MYT)
- Status: accepted

## Context
- Base Sepolia has no B20 token and no "Coinbase <TICKER>" feed, so the demo needs `MockB20` + `MockFeed` whose values the
  project copies from Base mainnet (measured values, `docs/RESEARCH.md`).
- Only NVDA and SNDK have a documented mainnet feed (`config/tokens.json`, from `lopeselio/base-stocks`). JNJc and PMc have
  none, so there is nothing true to mirror for them.
- Every faucet checked for Base Sepolia (Alchemy, Coinbase CDP, Chainstack, QuickNode) needs a login, an API key or a mainnet
  balance. The wallets therefore wait for a hand-lane drip (entry item 9, 2026-stocks-maxxing-season).
- Builder Code: `POST https://api.base.dev/v1/agents/builder-codes` with `{"wallet_address": <deployer>}` (no auth)
  returned `bc_bhch2dwq` for the deployer on 2026-12-09 13:10 UTC.
- `forge script` cannot append bytes to the calldata it broadcasts, and the ERC-8021 suffix must be on every transaction.

## Decision
- Two project test wallets, `~/.config/sharefeed/keys/sepolia-{deployer,cermin}` (0600, outside the repo; addresses in
  `config/sharefeed.json` `sepoliaDemo.projectWallets`). Never an owner wallet, never mainnet gas.
- `scripts/chain/sepolia-plan.ts` (pure, `tests/sepolia-plan.test.ts`) builds the ordered steps;
  `scripts/chain/deploy-sepolia.ts` (viem) sends them:
  - NVDAc and SNDKc: `MockFeed`, `MockB20` (live mainnet `uiMultiplier`), `ShareFeed`, `ShareTwap` (capacity from config).
  - `SNDKc-replay`: a `MockB20` at 1x on the SNDKc mock feed, with `setScheduled(8x, now + 48 h)` — a replay of the real
    SNDKc 1 -> 8 change so the pending warning is visible. It is labelled as a replay; no real token is said to change.
  - The mirror wallet copies each mainnet `latestRoundData` (answer + its mainnet `updatedAt`), schedules the replay and
    records two `checkpoint()` calls on the replay ShareTwap — project work, never counted as usage.
  - The deployer tops up the mirror wallet once (testnet ETH between project wallets).
- Every transaction = calldata or initcode + `Attribution.toDataSuffix` (`ox/erc8021`). The runner reads each transaction
  back and stops when the suffix is missing or the receipt reverted. Constructors decode only the bytes they need, so
  trailing suffix bytes do not change any argument (`contracts/test/BuilderSuffix.t.sol`).
- Mainnet reads go through the polite RPC client (`scripts/spike/rpc.ts`, ≤ 1 request / 400 ms per host, 403/429 = next
  host). Sepolia transport uses the same client. The runner refuses any chain except 84532 unless the RPC is localhost.
- State in `state/<net>-deploy.json` (ignored) makes a rerun resume; the result goes to `deployments/base-sepolia.json`
  with each ShareFeed answer checked against `answer × 1e18 / multiplier` before the file is written.
- Sourcify: `scripts/chain/verify-sepolia.sh` passes the bare constructor args recorded per creation. The creation input
  ends with the suffix, so only a runtime match is expected.
- Rehearsal on a local anvil chain with live mainnet values: `evidence/anvil-rehearsal-p4.json`.

## Rollback
Testnet contracts cannot be removed. A fresh deployment = delete `state/sepolia-deploy.json` and rerun (new addresses).
Dropping the suffix = remove `withSuffix` in the runner; the contracts do not depend on it.
