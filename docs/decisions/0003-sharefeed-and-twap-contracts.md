# 0003 — ShareFeed and ShareTwap contract design

- Date: 2026-12-09 (MYT)
- Status: accepted

## Context
P2 turns the ADR 0002 answer (the Coinbase stock feed prices one TOKEN) into contracts: a share-equivalent AggregatorV3
feed per B20 token, a scheduled-change warning, and a TWAP that stays usable across multiplier changes. The plan text
("token-price TWAP falls 87.5 % on 1 → 8") was written before P1; P1 showed the opposite: the token price is continuous
across SNDKc 1 → 8 (759.84 held through the change) and the share price is what moves (÷ 8, new share units).

## Decision
1. `ShareFeed.latestRoundData()` answer = `tokenAnswer × 1e18 / uiMultiplier()`, **rounded down** (integer division,
   answer > 0). Round id / timestamps are the source's. Multiplier read live on every call (applies by time, ADR 0002).
2. Reverts, all named: `StalePrice` (older than immutable `maxStaleness`, or `updatedAt` in the future), `NonPositivePrice`,
   `ZeroMultiplier`, `PriceOverflow` (product above uint256 or result above int256). `getRoundData` reverts
   `HistoricalRoundsUnsupported`: a past round was priced under a multiplier the contract cannot recover.
3. `pendingAction()` = `(pending, current, next, effectiveAt, secondsUntil)` with the P1 rule (`effectiveAt > now` AND
   `next != current`); when nothing is pending `next = current` and `secondsUntil = 0`. `assertNoActionWithin(window)`
   reverts `ActionWithin` when `secondsUntil ≤ window`; `assertNoActionWithinGuard()` uses the immutable `guardWindow`.
4. `ShareTwap` (one per ShareFeed) integrates the TOKEN price over time (ring buffer of `capacity` checkpoints; each
   stores timestamp, cumulative, price held from then). `consult(window)` = token TWAP converted with the multiplier in
   force NOW, i.e. a split-adjusted TWAP in today's shares. A window crossing 1 → 8 never blends old and new share units:
   replay of the recorded SNDKc samples gives TWAP within 1 % of spot, while a naive average of share prices read on each
   side is > 300 % off (`contracts/test/Vectors.t.sol`). `consultTokenPrice(window)` exposes the raw token TWAP.
   Dividend-style multiplier changes are adjusted the same way (total-return style), stated in the SDK/README later.
5. `checkpoint()` is public and permissionless (one per second; reverts on a stale feed); `consult` reverts
   `CheckpointStale` when the newest checkpoint is older than the feed's `maxStaleness`. Project-wallet checkpoints are
   project work, never usage.
6. No owner, no setters, no `payable`, no transfers, no `delegatecall`/`selfdestruct` in ShareFeed/ShareTwap.
   `MockB20`/`MockFeed` (Sepolia demo only) have setters restricted to an immutable mirror wallet; `MockB20` switches its
   multiplier at `effectiveAt` by time, like mainnet (checked against the recorded SNDKc samples).
7. Shared vectors `evidence/vectors.json` (inputs copied from `evidence/mainnet-p1.json`) drive both forge and vitest.

## Rollback
Contracts are not deployed yet (P4). If a consumer needs per-round history, add a separate snapshot contract rather than
serving `getRoundData` with today's multiplier. If ADR 0002 flips (feed per share), ShareFeed returns the answer unchanged
and ShareTwap must integrate share price × multiplier instead; the SNDKc replay test then needs a new recording.
