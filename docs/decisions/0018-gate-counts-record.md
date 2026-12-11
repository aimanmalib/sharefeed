# 0018 — Test counts come from one gate-run record; one video in the README head

## Context
README.md, README.ms.md, the badge and the form text (`docs/hantar/HANTAR.md`) quoted 247 vitest tests from Depot run
`3t6hx5jnc6`, while later runs had more tests. The numbers were typed in four places. The submission check also warned that
the README head (first 60 lines) linked two videos: the YouTube upload and the repo mp4 (PL-40).

## Decision
- `evidence/gate-run.json` holds the run id, date and counts of the latest full gate run (vitest tests/files, forge
  tests/suites, coverage, Playwright).
- `node scripts/readme-gate-counts.mjs` writes those numbers into both READMEs and the form text.
- `tests/readme-sources.test.ts` fails when the badge, table, paragraph or run id differ from the record, when the record's
  forge count differs from the `function test…` count in `contracts/test`, or when the head links more than one video.
- The repo mp4 stays in the repo; the READMEs name it under «Tests and evidence» / «Ujian dan bukti» instead of the head.

## Rollback
Revert the commit; the READMEs keep the last numbers written and the test returns to its previous checks.
