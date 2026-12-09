# 0013 — Bankr skill catalog entry and one pull request

- Date: 2026-12-10 (MYT)
- Status: accepted (the commit-trailer choice is open, see below)

## Context
The Bankr skills catalog takes a folder per skill: `SKILL.md` (name + description front matter), `catalog.json`
(schemaVersion 1, slug = folder name) and a square logo, plus one row in the README table, through a pull request. The skill
file already exists (ADR 0012). The catalog repo asks contributors to add no AI-attribution lines to commits or PR bodies.
The house check for outside pull requests (`gilap sumbang --periksa`, rule D50) requires a `Co-Authored-By: Claude` line on
every commit. The two rules cannot both hold for this one commit; which wins is a disclosure choice for the owner.

## Decision
- `config/bankr-catalog.json` holds every catalog value (provider, URL, demo, setup steps, README text, PR target and title).
- `scripts/bankr/catalog.mjs` builds `evidence/bankr-catalog/sharefeed/` (SKILL.md and logo copied from their sources,
  catalog.json written) and `README-row.md`; `--check` fails on drift. `tests/bankr-catalog.test.ts` checks a fresh build
  equals the committed files, the catalog rules, the front matter, a square SVG logo, and the README row insertion.
- `scripts/bankr/pr.sh` opens ONE pull request from `aimanmalib:add-sharefeed`: an existing PR is reported and nothing else
  runs; it builds the commit in a temp clone (exactly 4 files), runs `gilap sumbang --periksa`, writes an intent file before
  pushing and the PR URL after. `--dry-run` stops before the push.
- The extra commit line is `pr.trailer` in config, and `pr.sh` refuses to push until `pr.trailerDecided` is true. With an empty
  trailer by recorded choice, the only `gilap` finding it accepts is the missing D50 line; any other finding blocks.

## Rollback
Close the pull request on GitHub and delete the `add-sharefeed` branch on the fork; the catalog folder in this repo is
evidence only and can be removed without touching code or the site.
