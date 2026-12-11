# 0015 — Submission form text filled from records, no private repo links

- Date: 2026-12-11 (MYT)
- Status: accepted

## Context
The form answers in `docs/hantar/HANTAR.md` linked the repository three times (Project socials, Core metrics sources, GitHub
field). The repository stays private until the submission gate opens it, so a judge following those links while it is private
would see a 404. The Core metrics line also said "6 Sharefeed contracts, 4 mock tokens and feeds" for 11 contracts; the
deployment record has 3 mock B20 tokens and 2 mock feeds, so the split was wrong. The outside-caller count, the progress posts
and the submission post were typed by the person filling the form. The reviewed submission post text (round 5 review, T4)
quotes the measured SNDKc numbers.

## Decision
- `HANTAR.md` holds slots instead of repository links: `{repo_or_docs}`, `{socials}`. `scripts/hantar/fill-form.mjs` fills them
  from `config/submission.json` and `gh repo view … --json visibility`: the repository URL only when PUBLIC, otherwise the public
  docs site https://sharefeed.sasateguh.com. Any other answer counts as private.
- The same script fills `{outside_callers}` / `{count_block}` from `evidence/traction-base-sepolia.json` and the post slots from
  `evidence/build-in-public.json` (newest first, at most three, the submission post kept apart). Empty records leave the slot.
- Core metrics opens with "Quest period: 5 Nov to 12 Dec 2026." and gives the split 6 Sharefeed (3 ShareFeed, 3 ShareTwap) +
  5 mocks (3 B20 tokens, 2 feeds).
- `POS-HANTAR.md` = the reviewed T4 text.
- `tests/form-fill.test.ts` locks this: no repository link in the template or in a PRIVATE fill; contract counts derived from
  `deployments/base-sepolia.json`; test counts equal to the README table; traction equal to its record. Sabotage runs: repo
  link put back in the template → 2 red; visibility ignored → 2 red; old 4-mock split → 1 red.

## Rollback
Revert the commit; HANTAR.md returns to typed links and the person filling the form edits them by hand.
