# 0019 — README screenshots are live captures tied to the UI source

Date: 2026-12-11 (MYT)

## Context
The README heads showed one live WebKit iPhone 13 capture (light) and one capture from the offline e2e run (dark),
both from 9 Dec. The submission checker (PL-36, proxy P22) warns when linked media is older than the last UI commit;
the last such commit was the judge-pack HTML template (ADR 0016), not the site. Commit dates alone cannot tell
whether a screenshot still shows the current page.

## Decision
- `scripts/site/live-shots.mjs` captures the live site (`config/sharefeed.json` `web.site.url`) on WebKit iPhone 13,
  EN and BM, light and dark (list in `web.site.liveShots`). It waits until the product frame says the value was read
  from Base mainnet just now (`src.live` text), and refuses to run when any UI source changed between the deployed tag
  (`deploy/CURRENT_TAG`) and HEAD.
- `evidence/shots/live-shots.json` records URL, deployed tag, time, sha256 per image and `uiSourceHash`
  (`scripts/site/ui-hash.mjs`: index.html, src, fonts, favicon, i18n, tokens).
- `tests/live-shots.test.ts`: image hashes match, the UI hash matches the current files, and both README heads show a
  light and a dark image from the manifest. Changing the page without capturing again is red.
- README ×2 heads now show live light + live dark. The offline e2e shots stay in `evidence/shots/` for the judge pack.
- `apps/web/public/logo.svg` is the source brand mark (the README head links it from the repo), not a capture; it is
  not part of the UI hash because the page draws its mark inline. The live site does not serve `/logo.svg` (it was
  added after the 9 Dec deploy); nothing on the page requests it.

## Rollback
Point the README `src` back at `evidence/shots/webkit-iphone13-*-dark.jpg` and delete `tests/live-shots.test.ts`,
`scripts/site/live-shots.mjs`, `scripts/site/ui-hash.mjs`, `evidence/shots/live-shots.json` and `web.site.liveShots`.
