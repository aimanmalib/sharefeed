# 0020 — The committed form text is the filled form

Date: 2026-12-12 (MYT)

## Context
The person filling the submission form reads `docs/hantar/HANTAR.md` from `origin/main`. Until now that file was the
template: the X submission post, the three progress posts, the outside-caller count and the GitHub field were slots
(`{submission_post_url}`, `{top_posts}`, …) that `scripts/hantar/fill-form.mjs` filled into a copy outside the repo.
The posts are now recorded, and the form needs numbers counted on the day it is sent.

## Decision
- The template moves to `content/hantar/HANTAR.template.md`. `scripts/hantar/fill-form.mjs` fills it from
  `evidence/build-in-public.json`, `evidence/traction-base-sepolia.json` and `config/submission.json` and writes
  `docs/hantar/HANTAR.md` (`--out -` prints instead). `scripts/readme-gate-counts.mjs` writes test counts into the template.
- A note at the top of the filled file names the count date and the repository visibility used (`gh repo view`), and the
  outside-caller line carries the count date: «counted at block N on 12 Dec 2026».
- `tests/form-fill.test.ts`: the committed file equals a fresh fill of the template from the records in the repo, only
  `{legal_name}` and `{telegram_handle}` stay open, and the submission post, the recorded progress posts and the dated
  count are present. `tests/readme-sources.test.ts` also checks the count date in both README Traction paragraphs.
- Day-of steps: `python3 scripts/chain/count-outside-callers.py` → `python3 scripts/hantar/copy-bip-urls.py` →
  `node scripts/hantar/fill-form.mjs` → README ×2 Traction line → `node scripts/judge-pack.mjs` (PDF quotes the block).
  When the repository becomes public, run `fill-form.mjs` again so the GitHub field and socials carry the repo link.

## Rollback
`git mv content/hantar/HANTAR.template.md docs/hantar/HANTAR.md`, drop `{fill_note}` and `on {count_date}` from it, point
`fill-form.mjs` and `readme-gate-counts.mjs` back at that path, and remove the `committed form` block from the test.
