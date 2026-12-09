# 0007 — Keep the Base Sepolia mirror fresh

## Context
The Sepolia demo (ADR 0005) serves mainnet values copied once at deploy time (9 Dec 2026 15:48 UTC). `ShareFeed`
reverts `StalePrice` once its feed round is older than `feed.maxStalenessSeconds` (3 days), so without a refresh every
demo feed would stop answering on 12 Dec. Mainnet multipliers also move (dividend adjustments, scheduled splits).

## Decision
- `node scripts/chain/deploy-sepolia.ts mirror [--check]` reads the latest mainnet round and ERC-8056 state of each
  `sepoliaDemo.mirrorTokens` entry plus the deployed mocks (addresses from `deployments/base-sepolia.json`), and sends
  from the mirror wallet only what moved. The pure rules live in `scripts/chain/mirror-plan.ts`:
  - feed: new round only when the mainnet round is newer and not ahead of Sepolia block time (`MockFeed.set` refuses
    future rounds; such a round waits for the next run); a feed is never rewound;
  - multiplier: a pending mainnet change (`effectiveAt > now` and a different next value) is scheduled the same way,
    otherwise a differing mainnet value is applied now; a change Sepolia already has pending (the replay token) is left
    to apply by time.
  Every tx carries the ERC-8021 builder-code suffix and is read back (same sender as the deploy). Tx records go to
  `state/sepolia-mirror.json`, never to tracked files, so a cron run leaves the tree clean. After sending, every
  deployed `ShareFeed` is read; one that still reverts exits 2.
- Mirror txs are project work, never usage or traction.
- `scripts/chain/mirror-cron.sh` runs it from the host crontab (line tagged `SHAREFEED-MIRROR`, installed with
  `--install`). Schedule, Node 22 path, log and lock file: `config/sharefeed.json` `sepoliaDemo.mirror`. Mon–Sat
  4×/day: mainnet stock feeds update on weekdays and Saturday picks up Friday's last rounds; an unchanged mainnet means
  no transaction.

## Rollback
`crontab -l | grep -v SHAREFEED-MIRROR | crontab -` stops the refresh; the feeds then go stale 3 days after the last
run and `ShareFeed` reverts `StalePrice` (the demo shows that state honestly). Reverting the commit removes the
subcommand; contracts on chain are untouched.
