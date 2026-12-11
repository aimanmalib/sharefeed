# 0017 — The CI gate runs under bash 3.2 (the macOS shell)

- Date: 2026-12-11 (MYT)
- Status: accepted

## Context
Both READMEs tell judges to run `bash scripts/gerbang-ujian.sh`. macOS still ships GNU bash 3.2, where `set -u` with an
empty array and a few newer expansions fail; the Depot runner has bash 5, so a break on a judge's Mac would go unseen
(submission gate lesson P33 / PL-59).

## Decision
- `scripts/ci/bash32.sh` downloads GNU bash from the URL in `config/sharefeed.json` `gate.bash32`, checks its sha256, builds
  it (bison regenerates the parser, which the 3.2 patch releases change; old C warnings are not errors) and prints the path.
- `.depot/workflows/gerbang.yml` runs `bash -n` with the runner's bash, then builds bash 3.2 and runs the WHOLE gate under
  it (typecheck, vitest, forge, coverage, Playwright). The gate prints `gerbang-ujian: bash <version>` so the log shows it.
- Built from source rather than the `bash:3.2` Docker image: the gate needs node, pnpm, Foundry and browsers from the runner,
  which an Alpine image does not have.
- Guard: `tests/gate-bash32.test.ts` (config pins a 3.2 release + sha256; workflow builds then runs the gate under it, red on
  the previous workflow; script holds no version, URL or hash).

## Rollback
`git revert` of this commit: the gate runs under the runner's bash again.
