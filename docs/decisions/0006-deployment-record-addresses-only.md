# 0006 — Deployment record holds contract addresses only

## Context
`deployments/base-sepolia.json` (ADR 0005) mixed contract addresses with tx hashes, creation ctor args, the builder-code
suffix and the two project wallet EOAs. Address scanners that take every `0x` + 40-hex match (the project gate checks
`eth_getCode` on the first matches) read the padded ctor args as `0x0000000000000000000000004006ae1707f0f733`, a
non-address with no code, and failed P4 although all 11 contracts are live.

## Decision
- `deployments/base-sepolia.json` keeps chain id, mirror block, explorer, builder code, `contracts` and `checks` only:
  every `0x` value in it is a deployed contract address.
- `deployments/base-sepolia.txs.json` holds the rest: `builderSuffix`, `projectWallets`, `txs` (hashes, ctor args).
- `deploy-sepolia.ts` writes both; `verify-sepolia.sh` reads `txs` from the file itself (anvil rehearsal evidence) or
  from its `.txs.json` sibling. `tests/deployment-sepolia.test.ts` asserts every `0x` value in the record is 20 bytes
  and that no wallets or txs are in it.

## Rollback
Merge the two files back (`txs`, `builderSuffix`, `projectWallets` into the record) and revert the script and test
changes of this commit; the contracts on chain are untouched either way.
