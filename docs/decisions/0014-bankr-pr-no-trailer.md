# 0014 — Bankr catalog pull request without an AI-attribution trailer

- Date: 2026-12-11 (MYT)
- Status: accepted
- Supersedes: the open trailer choice in ADR 0013 (rest of 0013 stands)

## Context
ADR 0013 held the push because two rules disagreed: the Bankr skills catalog asks for no AI-attribution lines, and the house
check for outside pull requests (`gilap sumbang --periksa`, D50) required one. Since then the house check carries a rule for
upstreams that forbid attribution (gilap D212, `trailer_larang_repo = ["bankrbot/skills"]`), and the house rule for event
material is no voluntary AI disclosure (D366). Both point the same way, so the choice is no longer open.

## Decision
- `config/bankr-catalog.json`: `pr.trailer = ""`, `pr.trailerDecided = true`, with the sources in `pr.$comment`.
- `scripts/bankr/pr.sh` now needs `gilap sumbang --periksa` to pass as is; the old branch that accepted a missing-D50 finding
  is gone. Tests check the recorded choice and that the check runs before `git push` (both red on the 0013 code).
- "independent open-source project" → "independent project" in the skill file and PR body: the repository is private until
  submission, so the shorter wording is true on every day.
- Pull request opened: https://github.com/BankrBot/skills/pull/923 (`aimanmalib:add-sharefeed`, one commit, 4 files).
  The URL is in `docs/hantar/HANTAR.md` (Final Partner) and both READMEs.

## Rollback
Close PR #923 and delete `add-sharefeed` on `aimanmalib/skills`; set `pr.trailerDecided` back to false to stop `pr.sh` pushing.
