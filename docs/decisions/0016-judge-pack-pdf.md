# 0016 — Two-page judge pack PDF printed from repo records

- Date: 2026-12-11 (MYT)
- Status: accepted

## Context
The submission gate warned (lesson P10 / PL-46) that the first 25 README lines link a video but no PDF judge pack, which
winning entries commonly carry. A hand-made deck would drift from the code and repeat numbers by hand.

## Decision
- `content/judge-pack/judge-pack.html` holds the text only; `scripts/judge-pack.mjs` fills it and prints
  `content/judge-pack.pdf` (A4, two pages, English) through Playwright's Chromium.
- Page 1: the problem in one line, a slope chart of the SNDKc 1 → 8 change drawn from `evidence/mainnet-p1.json` (last round
  before, first round after, and the per-share value it would have shown), the live site in two WebKit iPhone 13 frames
  (`evidence/shots/`, light and dark), and four steps for judges. Page 2: every ShareFeed and ShareTwap address from
  `deployments/base-sepolia.json`, the Sourcify count from `evidence/sourcify-base-sepolia.json`, the outside-caller count
  and block from `evidence/traction-base-sepolia.json` (project wallets left out), what is new over the MIT references,
  limits, and where to look.
- Fonts, colours and logo are the site's own (`apps/web/public/`). No number is typed in the template; the guard test
  fails on a stray digit.
- `README.md` and `README.ms.md` link the PDF in the header row. The PDF links the GitHub repository: it is only reachable
  from inside the repository, so the link works whenever the PDF can be seen (unlike the form text in ADR 0015).
- Rerun `node scripts/judge-pack.mjs` (through the browser queue) whenever the traction count, contracts or shots change.
- Guard: `tests/judge-pack.test.ts` (placeholders filled, no stray digit, SNDKc proof from records, PDF has two pages,
  both READMEs link it in the first 25 lines).

## Rollback
`git revert` of this commit removes the PDF, its template and the README links.
