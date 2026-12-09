# 0001 — Repository skeleton, gate and entry registration timing

- Date: 2026-12-09 (MYT)
- Status: accepted

## Context
Sharefeed needs Solidity contracts, a TypeScript SDK and a static demo site in one private repo, gated on Depot CI.
The plan asks the gate to fail when zero tests are collected and to print counts. The plan also asks P0 to run
`entri.py trek-projek … Programmable /home/claude/sharefeed`, but measured on 9 Dec 2026 that command refuses a folder that
is not yet an entry repo ("bukan repo entri — daftar dahulu: entri.py repo-lain … tambah"), while the same plan forbids
`repo-lain tambah` before P7 so the submission gate does not judge half-built material.

## Decision
- pnpm workspace (`packages/*`, `apps/*`), root `"private": true`; every package `"private": true`. Node 22, pnpm 12.9.1.
- Foundry in `contracts/` with solc 0.8.28, forge-std v1.17.0 as a git submodule; no OpenZeppelin.
- One vitest run for the repo (`vitest.config.ts` includes `tests/` and `packages/*/test`); no `passWithNoTests`.
- `scripts/gerbang-ujian.sh`: typecheck → vitest (count from the JSON reporter, 0 = fail) → forge test (count parsed from
  the summary line, 0 or unparsable = fail) → `contracts/src` line coverage ≥ `config/sharefeed.json gate.contractLineCoverageMinPct`.
- Changeable values live in `config/sharefeed.json` (alert window 86400 s, staleness 259200 s because stock feeds are 24/5,
  RPC hosts and spacing, selectors) and `config/tokens.json` (demo tokens; multipliers are read on chain, never stored).
- Entry track registration moves to P7, right after `repo-lain tambah`, in the same slice. P0 does not touch the entry file.

## Rollback
Delete the scaffold files; nothing outside the repo was changed. If entry registration must happen earlier, run
`repo-lain tambah` then `trek-projek` together and accept that the submission gate will judge an unfinished repo.
