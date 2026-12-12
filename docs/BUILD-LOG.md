# Build log (MYT)

- 2026-12-09 20:10 — P0 skeleton: pnpm workspace, `packages/sdk` (token-list parser + pending-change rule), Foundry
  `contracts/` with `MultiplierMath` (same rule), config + i18n, `scripts/gerbang-ujian.sh`. Host run: vitest 14 tests,
  forge 5 tests (2 fuzz × 1000 runs), `contracts/src` line coverage 100 %. Zero-test check: `forge test --match-test zzz`
  exits 0 with no "tests passed" line → gate's count is empty → fails; `vitest run zzz-none` exits 1. `entri.py trek-projek`
  refused the folder (not yet an entry repo) → moved to P7 (ADR 0001).
- 2026-12-09 20:25 — Depot gate run `s6wwg380zb` (log `zlscl7g10p`) on `15f163f`: vitest 14, forge 5, coverage 100 %, PASS.
- 2026-12-09 20:22 — P1 mainnet spike (`scripts/spike/p1-mainnet.ts`, read-only, head 68,141,626): SNDKc 1 → 8 announced
  block 59,674,150, effective by time at block 59,802,122 (no logs); NVDAc dividend change block 52,041,960 (tx).
  SNDK feed 759.84 → 709.22 across the change ⇒ feed is per token (ADR 0002, `docs/RESEARCH.md`). 392 archive calls
  on mainnet.base.org, 0 × 429. publicnode 403 on old `eth_getLogs` → drpc first.
- 2026-12-09 20:25 — Sabotage: `isChangePending` → `newUIMultiplier !== 0n` makes `tests/evidence-p1.test.ts` pending-rule test
  fail (1 failed / 7 passed); restored.
- 2026-12-09 20:35 — Depot gate run `4xkt1cp0l8` (log `l5gqcbb5pp`) on P1: vitest 32, forge 5, coverage 100 %, PASS.
- 2026-12-09 20:50 — P2 contracts: `ShareFeed` (share-equivalent AggregatorV3, `pendingAction`, `assertNoActionWithin`),
  `ShareTwap` (split-adjusted TWAP, public `checkpoint()`), `MockB20` + `MockFeed` (mirror-only setters), shared
  `evidence/vectors.json` (ADR 0003). Host: forge 42 tests (5 fuzz × 1000), `contracts/src` line coverage 100 % (156/156);
  vitest `tests/vectors.test.ts` 6. SNDKc replay: TWAP across 1 → 8 within 1 % of spot; naive share-price blend > 300 % off.
- 2026-12-09 20:50 — Sabotage: `÷ multiplier` → `× multiplier` in `ShareFeed.toSharePrice` → forge 9 failed / 33 passed;
  restored. `grep -E "payable|transfer\(|delegatecall|selfdestruct" contracts/src` = no match.
- 2026-12-09 21:00 — Depot gate run `wc09s7rxb9` (log `1rsp9pqvt0`) on `09b166b`: vitest 38, forge 42, coverage 100 %, PASS.
- 2026-12-09 21:05 — P3 SDK (ADR 0004): `toSharePrice` + branded `TokenPrice`/`SharePrice`, `pendingAction`/`actionWithin`,
  `readToken`/`readShareFeed` (viem multicall, one request each), `TwapReplay`/`replayTwap`. New shared vectors
  `twapSndkc.consult` (2 h / 1 d / 7 d / 14 d at the last SNDKc sample): forge `test_SndkcReplay_ConsultVectors` and vitest
  `packages/sdk/test/twap.test.ts` assert the same numbers. Host: vitest 64 (11 files), forge 43.
- 2026-12-09 21:05 — Sabotage: SDK pending rule → naive `newUIMultiplier != 0` → 6 vitest failed (SNDKc-after-change case,
  shared pending vectors); `toSharePrice` `÷` → `×` → 5 failed. Both restored.
- 2026-12-09 21:20 — P4 (part): project test wallets created with `cast wallet new` (keys 0600 in `~/.config/sharefeed/keys`,
  values never printed): deployer `0x3035d5781e8F20f6cFeF01E6D0f6379Adacb7F5e`, mirror `0x7e50AC64958D50b28eb330d083CF23e4de896aA8`.
  Builder Code `bc_bhch2dwq` registered for the deployer (api.base.dev). Base Sepolia balance 0: every faucet checked needs a
  login or API key → a manual faucet step outside the repo, target Fri 11 Dec 12:00 MYT. ADR 0005.
- 2026-12-09 21:25 — Anvil rehearsal of `scripts/chain/deploy-sepolia.ts` with live mainnet values (mainnet block 68,158,610):
  17 transactions, all ending with the ERC-8021 suffix; `cast call <SNDKc ShareFeed> latestRoundData()` = 8,766,000,000
  = mirrored token answer 70,128,000,000 ÷ 8; NVDAc 13,233,999,999 (13,241,119,092 ÷ 1.000537…); `SNDKc-replay`
  pendingAction = (true, 1e18, 8e18, now + 172,800 s). Rerun resumes and only rewrites the summary.
  Record: `evidence/anvil-rehearsal-p4.json`. Tests: vitest +14 (`tests/sepolia-plan.test.ts`), forge +2 (`BuilderSuffix.t.sol`).
- 2026-12-09 21:30 — BIP draft `docs/bip/01-20261209-share-price.md` (266 chars): `entri.py pos … semak` LULUS rc 0.
- 2026-12-09 21:45 — Review fix: `scripts/chain/verify-sepolia.sh` cd'd to `scripts/contracts` (missing). Now resolves
  `contracts/` from its own dir, resolves a relative `$1` before cd, and takes `FORGE`/`VERIFY_GAP_S` for tests. Regression
  `tests/verify-sepolia.test.ts` runs it on `evidence/anvil-rehearsal-p4.json` with a fake forge (2 tests; red on old script).
- 2026-12-09 21:55 — Internal notes out of the tree: the plan file under `docs/` and the agent notes file at the root are no
  longer tracked (kept locally and ignored via `.gitignore`: `dalaman/`, the root notes file, the plan-file glob). Internal
  wording in the Depot workflow comments, ADR 0005, the SDK pending-rule comment and this log was rewritten. Internal-terms
  scan after the change: two `.gitignore` lines only, both intentional — `.autopilot/` (local runner state must never be
  committed) and the plan-file glob (stops the plan coming back).
- 2026-12-09 22:00 — Demo-site directions, before building `apps/web`: three static mockups in `apps/web/mockups/{a,b,c}`
  with real recorded numbers (SNDKc 685.76 ÷ 8 = 85.72; naive 14-day share TWAP 479.84 against 96.90 from the shared
  vectors; the 25,595 s notice before the 1 → 8 change). A = the division set huge over a ribbon that fans into eight
  strands; B = dark oscilloscope with the struck naive average; C = countdown replay with a token-block field. Each page
  switches EN / BM (`?lang=ms`). Checked in WebKit at iPhone 13, 320 px and 1440 px: no horizontal overflow, no console
  errors. Owner-taste scan: A clean; B one warning (device frame inside the scope counts as a nested card); C clean after
  the clock digits stopped being bare two-digit leaves. Fonts are self-hosted (OFL, see NOTICE). The chosen direction is
  carried into `apps/web`; the other two are deleted then.
- 2026-12-09 23:50 — Base Sepolia deploy (P4), from the project test wallets only. The deployer had 0.0495 test ETH;
  `node scripts/chain/deploy-sepolia.ts` sent 17 transactions, every one carrying the `bc_bhch2dwq` ERC-8021 suffix (read
  back per tx): fund the mirror wallet, 11 creations (MockFeed ×2, MockB20 ×3, ShareFeed ×3, ShareTwap ×3), two feed
  sets, the replay token's scheduled 1 → 8 change (effective 2026-12-11 15:48:27 UTC), two `checkpoint()` calls from the
  mirror wallet (project work, never usage). Mainnet mirror block 68,204,639. `cast code` non-empty for all 11 addresses.
  `cast call 0x83d4d839d3cba3d66c86ed38a18aca291e87be3a "latestRoundData()"` (SNDKc ShareFeed) = 9,359,200,000 =
  mirrored token answer 74,873,600,000 ÷ 8. `scripts/chain/verify-sepolia.sh`: Sourcify `exact_match` (runtime) for all
  11, recorded in `evidence/sourcify-base-sepolia.json` (creation match is null by design: the suffix). New offline test
  `tests/deployment-sepolia.test.ts` (7) checks the record's shape, arithmetic and Sourcify coverage.
- 2026-12-10 00:10 — P4 gate fix (ADR 0006): the gate read padded ctor args in `deployments/base-sepolia.json` as the
  address `0x…4006ae1707f0f733` (no code). Record now holds contract addresses only; hashes, ctor args, builder suffix
  and wallets moved to `deployments/base-sepolia.txs.json`. `eth_getCode` non-empty for all 11 addresses left in the
  record. New test "holds addresses only" fails on the old record (60-char builder suffix) and passes now; verify script
  test covers the split record (vitest 11 in the two files).
- 2026-12-10 00:15 — P4b (ADR 0007): `deploy-sepolia.ts mirror` + `scripts/chain/mirror-plan.ts` + cron wrapper
  `scripts/chain/mirror-cron.sh`. Anvil rehearsal (port 8547): after a sabotaged old SNDKc round and NVDAc multiplier
  set to 1e18, `mirror` sent `NVDAc b20.setMultiplier(1000537939576369481)` + `SNDKc feed.set`, all three ShareFeeds
  answered again (SNDKc had reverted `StalePrice`), a rerun sent nothing. Base Sepolia: first run sent NVDAc
  `0x723520e8…` + SNDKc `0x1749eba6…` feed rounds; the cron wrapper under `env -i HOME PATH=/usr/bin:/bin` sent SNDKc
  `0x43bd0bf6…`, then ShareFeed NVDAc 13,335,999,999 / SNDKc 9,301,567,500, fresh for ≈ 258,000 s. Crontab line
  `SHAREFEED-MIRROR` installed (`17 1,7,13,19 * * 1-6`). ≈ 4.4e11 wei per mirror tx; mirror wallet holds ≈ 9.96e14 wei.
  vitest +15 (`tests/mirror-plan.test.ts` 12, `tests/mirror-cron.test.ts` 3).
- 2026-12-10 00:40 — P5 demo site (`apps/web`, ADR 0008) in the approved direction A. Live mainnet read checked once
  from the host (Chromium): SNDKc 738.75 ÷ 8 = 92.34 at block 68,217,707; Sepolia ShareFeeds answered (replay token
  "change to ×8 in 1 d 23 h"); outside checkpoint callers = 0. Playwright offline: 9 checks + 3 screenshot runs pass
  (WebKit iPhone 13, WebKit 320, Chromium 1440); iPhone 13 EN/BM light/dark in `evidence/shots/`. Removing the
  `cp.btn` key from `ms.json` turns 2 vitest parity checks red. Mockups removed from the tree (history `d779ef1`).
- 2026-12-10 01:00 — P6 site deploy pieces (ADR 0009): nginx image, deploy script with rollback holder, generated CSP,
  BM page at `/ms/`, EN + BM preview cards (real first screen, 86 / 92 KB), robots + sitemap. DNS A record
  `sharefeed.sasateguh.com` proxied via `cf-dns.py` (dig @1.1.1.1 = Cloudflare). Progress post draft
  `docs/bip/02` passes `entri.py pos semak`.
- 2026-12-10 01:05 — P6 live. Deploy `cdc8ed7-202612091657`, then `e06d350-202612091659`; `--rollback` put
  `cdc8ed7` back (/ 200, /ms/ 200, holder = e06d350), a second `--rollback` returned to `e06d350` (both 200).
  `~/bin/meta-awam https://sharefeed.sasateguh.com/` rc 0 (og:image 86 KB; /ms/ 91 KB). Live WebKit iPhone 13:
  EN + BM read Base mainnet under the CSP (SNDKc 734.17 ÷ 8 = 91.77, block 68,225,652), console clean, no overflow
  (`evidence/shots/live-webkit-iphone13-{en,ms}.jpg`). `/ms` → 301 `/ms/`; HTML `no-cache, no-transform`, gzip.
- 2026-12-10 01:20 — P19b internal notes out of history (ADR 0010). Commits that touched `CLAUDE.md` or `docs/PELAN-*.md`
  (old SHAs): 1358745 c6127cd 028af04 87fb7d2 230e07f 8c440fb 9b0d277 32f7ab7 15f163f f4317ea. `git filter-repo` on a temp
  mirror: 24 → 21 commits, HEAD tree diff vs old HEAD empty, `git log HEAD -- CLAUDE.md 'docs/PELAN-*.md'` empty.
  Force-pushed with lease to GitHub + local mirror: old HEAD `c80492d` → new `3ccb5b1` (`e06d350` → `b33293c`); the
  running image keeps its old tag name. Depot gate on the same tree: vitest 215, forge 45, coverage 100 %, Playwright 12.
  Jury README (EN) + `README.ms.md` written; `gilap readme --profil kod` rc 0 with ⚠2 named: no community files
  (CONTRIBUTING / CODE_OF_CONDUCT / issue templates) and no GitHub repo description (set at the publishing step, P7).
- 2026-12-10 01:30 — Fresh GitHub repo (ADR 0011). GitHub still served the pre-rewrite commits after the force-push
  (`commits/c80492dc` answered, tree `dca059c` listed `CLAUDE.md`). Old repo renamed to
  `aimanmalib/sharefeed-old-history-20261209` (private, archived); new private `aimanmalib/sharefeed` holds only the
  rewritten history (`ls-remote` = `aac0ce4`), added back to the Depot CI app. On the new repo `commits/c80492dc`,
  `commits/c6127cd`, `commits/dca059c…` = 422 "No commit found"; `git/trees/dca059c…` = "Invalid object requested".
- 2026-12-10 02:15 — P7 submission package (ADR 0012). `docs/hantar/HANTAR.md` (every form field), `POS-HANTAR.md`
  (257 chars, `entri.py pos semak` LULUS), `content/bankr/sharefeed/SKILL.md`. Honest count at Base Sepolia block 69,579,191:
  `checkpoint()` callers outside the project = 0 (all 5 txs to the TWAP contracts came from the 2 project wallets).
  Video: cast calls at block 69,579,808 (MockFeed SNDKc 74,412,540,000 → ShareFeed 9,301,567,500 = ÷ 8; replay
  `pendingAction` = true, 1e18 → 8e18); live site recorded 1920 × 1080, encoded on the kolam pool (`berat --resepi ffmpeg`,
  82 s): 83.6 s, H.264 + mov_text subtitles, no audio, 4.1 MB. First take had no captions (site CSP blocked the overlay
  styles) → `bypassCSP`; second take: TWAP caption did not match the chart and the terminal overflowed → fixed. Entry:
  `entri.py repo-lain … tambah ~/sharefeed` + `trek-projek … Programmable ~/sharefeed` rc 0. `gilap readme --profil kod`
  LULUS ⚠1 (no community files).
- 2026-12-10 03:50 — P7b Bankr catalog entry (ADR 0013): `config/bankr-catalog.json` → `scripts/bankr/catalog.mjs` →
  `evidence/bankr-catalog/sharefeed/{SKILL.md,catalog.json,logo.svg}` + `README-row.md` + `PR.md`; vitest +8
  (`tests/bankr-catalog.test.ts`); sabotage slug `share-feed` in catalog.json → 3 red. Upstream format read from
  BankrBot/skills README at `4bf668a`. `scripts/bankr/pr.sh --dry-run`: 4 files, 110 insertions; without a trailer
  `gilap sumbang` reports only the missing D50 line and the script blocks; with `Co-Authored-By: Claude …` it passes.
  Push held until the owner picks the trailer rule. `SKILL.md` "price one TOKEN" → "price one token, not one share"
  (house style check flags all-caps words).

## 2026-12-11 20:45 MYT — Bankr catalog PR opened without trailer (ADR 0014)
- `config/bankr-catalog.json` trailer decided: none (D366 + gilap D212). `pr.sh` requires `gilap sumbang --periksa` to pass;
  dry run commit `518574d`: "pengarang, trailer, fail dan semakan bebas lulus — boleh push". Real run opened
  https://github.com/BankrBot/skills/pull/923 (OPEN, head `add-sharefeed`, author `aimanmalib`, no trailer in the message).
- vitest `tests/bankr-catalog.test.ts` 11 passed (+2: recorded choice, check before push; both red on the old config/script).
- "open-source" dropped from the skill file and PR body (repo still private). URL recorded in HANTAR.md and both READMEs.

## 2026-12-11 (Fri) ±20:50 MYT — P10a: README for judges (criteria, honest Traction, Build in public)

- Both READMEs gain "How this entry meets the three judging criteria" (50 % Traction / 25 % Product / 25 % Build in public,
  one paragraph each) and a dated "Build in public" list.
- Traction measured by the new `scripts/chain/count-outside-callers.py` (same rule as `countCallers()` on the site):
  Base Sepolia block 70,357,332, outside `checkpoint()` callers **0**; project callers 1 wallet, 2 txs (left out).
  Record: `evidence/traction-base-sepolia.json`.
- BIP URLs copied (not typed) by `scripts/hantar/copy-bip-urls.py` from the manual lane's `bip-urls.json` / `youtube.json`
  into `evidence/build-in-public.json`: 1 Sharefeed post (10 Dec), no submission post yet, no Sharefeed YouTube URL yet.
- Head video link: the YouTube Unlisted URL for Sharefeed is not recorded yet, so the relative mp4 link stays until it is
  (PELAN P10a part 1 ⏸).
- `tests/readme-sources.test.ts` (10 tests): every X/YouTube URL in both READMEs is in the copy, the Traction paragraph
  quotes the recorded block and count, both READMEs quote the same test counts. Sabotage (unknown x.com URL + wrong block
  in README.md) = 2 red.
- README.ms.md test line reworded ("N ujian dalam M fail, semua lulus") so `semak_pl` P38 no longer reads the two suites
  as two different counts.
- Depot gate run `3t6hx5jnc6` LULUS: vitest 247 in 25 files, forge 45 in 6 suites, `contracts/src` coverage 100 %,
  Playwright 12. Counts updated in both READMEs and HANTAR.md (226 was stale since P7b).

## 2026-12-11 (Fri) ±21:10 MYT — P9b: form text filled from records (ADR 0015)
- `scripts/hantar/fill-form.mjs` + `config/submission.json`: repository link only while the repo is PUBLIC (today PRIVATE →
  GitHub field = https://sharefeed.sasateguh.com, 0 repository links in the filled form); traction and post slots from
  `evidence/`. Filled copy for the manual lane: `~/portal/uploads/sharefeed-HANTAR-filled.md`.
- Core metrics: Quest period line; contract split fixed to 6 Sharefeed + 5 mocks (was "4 mock tokens and feeds").
- `POS-HANTAR.md` = reviewed T4 text. `tests/form-fill.test.ts` 11 tests; sabotage runs red (2 / 2 / 1).

## 2026-12-11 (Fri) ±21:10 MYT — P10c: two-page judge pack PDF (ADR 0016)

- `content/judge-pack.pdf` printed by `scripts/judge-pack.mjs` from `content/judge-pack/judge-pack.html`; every value from
  `evidence/`, `deployments/`, `config/` and `contracts/test` (45 Foundry tests, 11 Sourcify exact matches, 0 outside callers
  at block 70,357,332). README header rows (EN + BM) link it. `tests/judge-pack.test.ts` 8 tests; the README-link and
  page-count tests are red on the previous commit (no PDF, no link).
- Gate warning P10 (PDF link in the first 25 README lines) cleared.

## 2026-12-11 (Fri) ±21:20 MYT — P9d: YouTube demo link in both READMEs
- The manual lane recorded the Unlisted YouTube upload of the 84 s demo (`youtube.json`, sent 13:03 UTC);
  `scripts/hantar/copy-bip-urls.py` copied it into `evidence/build-in-public.json`.
- README.md and README.ms.md: the ▶︎ header link and the "Watch" line now play the YouTube upload; the mp4 stays in the repo,
  linked as a file. `tests/readme-sources.test.ts` +3 tests (header link = last recorded upload; sabotage); the header test
  is red on the previous README (repo-relative mp4).
- Build-in-public posts recorded for Sharefeed: still 1.

## 2026-12-11 (Fri) ±21:40 MYT — P10d: gate under bash 3.2 (ADR 0017)
- `.depot/workflows/gerbang.yml` builds GNU bash 3.2.57 from source (pinned sha256 in `config/sharefeed.json`) and runs
  `scripts/gerbang-ujian.sh` under it; the gate prints the bash version. `tests/gate-bash32.test.ts` +5 tests (red on the
  previous workflow).

## 2026-12-11 (Fri) ±21:45 MYT — P10e: counts from the gate record, one video in the README head (ADR 0018)
- Depot run `rv439vwtdd` (bash 3.2.57): vitest 280 in 28 files, forge 45 in 6 suites, `contracts/src` 100 %, Playwright 12.
  Written to `evidence/gate-run.json`, then into README ×2 + HANTAR.md by `scripts/readme-gate-counts.mjs`.
- `tests/readme-sources.test.ts` +6 tests (red on the previous README: badge 247 ≠ record).

## 2026-12-11 (Fri) ±22:00 MYT — P10f: README shots captured from the live site again (ADR 0019)
- `scripts/site/live-shots.mjs` via `ujian-pelayar.sh`: 4 WebKit iPhone 13 captures of sharefeed.sasateguh.com
  (deployed `e06d350-202612091659`), EN/BM × light/dark, each after the frame showed a fresh Base mainnet read.
- README ×2 heads: live light + live dark (dark was the offline e2e capture). `evidence/shots/live-shots.json` binds
  each image to its sha256 and the UI source hash; `tests/live-shots.test.ts` +5 (red on the previous README heads;
  red when `styles.css` changes without a new capture).
- Depot run `tsbfd5x3kr`: vitest 285 in 29 files, forge 45, `contracts/src` 100 %, Playwright 12 → `evidence/gate-run.json`,
  README ×2 + HANTAR.md by `scripts/readme-gate-counts.mjs`.
- P22 proxy still lists two files, kept on purpose: `logo.svg` = unchanged source mark, not a capture (ADR 0019);
  `evidence/video/sharefeed-demo.mp4` (9 Dec 17:53 UTC) was recorded after the last UI-source commit `8909d9a`
  (9 Dec 16:57 UTC), so it shows the current page; the trigger is the judge-pack template (ADR 0016), not the site.

## 2026-12-12 (Sat) ±15:50 MYT — P10b: the committed form text is the filled form (ADR 0020)

- Counter again: 0 wallets outside the project called `checkpoint()`
  at Base Sepolia block 70,698,622 (12 Dec 07:46 UTC); project wallets: 1 wallet, 2 txs, left out. `docs/hantar/HANTAR.md`
  is now the filled form (submission post, three progress posts newest first, dated count, docs site in the GitHub field
  while the repo is private); template in `content/hantar/HANTAR.template.md`. README ×2 Traction line and judge-pack PDF
  re-filled from the same record. `tests/form-fill.test.ts` +6 (red on the previous HANTAR.md: 4),
  `tests/readme-sources.test.ts` date check (red with the 11 Dec line).

## 2026-12-12 (Sat) ±17:25 MYT — P11a: plain-language one liner (round-7 review)
- Form field «One liner» in `content/hantar/HANTAR.template.md` = review text PH10 §6-A verbatim (39 words, 239 characters):
  what Sharefeed is, the SNDKc 1 token = 8 shares fact, and the Chainlink interface. `docs/hantar/HANTAR.md` re-filled
  with `node scripts/hantar/fill-form.mjs --visibility PRIVATE` (ADR 0020 step).
- `tests/form-fill.test.ts` +4: committed form carries the template's one liner; ≤ 40 words / ≤ 240 characters; «since 20 Nov …
  8 shares» equals the SNDKc change in `evidence/mainnet-p1.json` (timestamp 1795150800, uiMultiplier 8e18); sabotage. Red on
  the previous template (1 failed).
- The fill note now writes the visibility in lower case («private»/«public») and the template note says «reports the repository
  as public»: `gilap sumbang --gaya` flagged the all-caps words (rc 1 on the previous HANTAR.md too); now rc 0. `legasi semak
  --kandidat docs/hantar/HANTAR.md` rc 0.

## 2026-12-12 17:50 MYT — narrated demo video v2 (ADR 0021)
- `sharefeed-demo-v2-bersuara.mp4` (owner file drop): v1 pictures + narration, 90.1 s, AAC 48 kHz, -16.0 LUFS, true peak
  -2.3 dBFS, sha256 81a38015ec41…; rendered on a pool machine through `berat --resepi ffmpeg`. Measurements, transcription
  and frames: `evidence/video-v2.md`.
- Ten lines in the Pegang v4 voice; Scribe transcription has all ten in order, 759.84 and 709.22 exact, the change spoken
  «from one to eight». Line 2 caption re-burned with the two feed rounds.
- Repository PUBLIC at render time (09:42 UTC), so the end card keeps the repository line.
- `tests/video-v2.test.ts` (15): script follows the v1 captions except the two named lines, spoken rounds equal the mainnet
  record, no line cut short, re-burn and end-card cover follow config and visibility. The first render (video 76.9 s vs
  audio 90.1 s on ffmpeg 7.1) is what the `stop=` frame-count assertion guards.

## 12 Dec 2026 18:15 MYT — P11d: SDK installable from a release tarball (ADR 0022)
- `packages/sdk` 0.1.0 builds `dist/` and packs through `publishConfig`; still `"private": true`, nothing on npm.
- `bash scripts/sdk/pack-check.sh`: tarball 8,663 bytes; clean-folder `npm i` + import → `toSharePrice(759.84, 8e18) = 9498000000`, rc 0.
- Install line on the site and READMEs comes from `config/sharefeed.json` `web.sdk.installUrl` (`tests/sdk-install.test.ts`).

## 2026-12-12 18:45 MYT — P11e: site deployed with the SDK install line
- Disk 21 GB free; `deploy/deploy.sh` → tag `767da70-202612121045`, public `/` and `/ms/` 200 (3 × 10 s re-check 200), `meta-awam` LULUS (og:image 86 KB).
- Live bundle carries `npm i https://github.com/aimanmalib/sharefeed/releases/download/v0.1.0/sharefeed-sdk-0.1.0.tgz`; WebKit iPhone 13 and 320 px, EN + BM: `scrollWidth == clientWidth` (390/390, 320/320).
- README live screenshots re-captured from the deployed site (`scripts/site/live-shots.mjs`); `tests/live-shots.test.ts` green again (the red gate since `767da70`).

## 2026-12-12 19:10 MYT — P9d: narrated video v2 and the new submission post copied in
- `scripts/hantar/copy-bip-urls.py` re-run: YouTube v2 https://youtu.be/2SVrwqV0M5M (90.1 s, narrated) and submission post 2131698618382119074 (12 Dec 10:32 UTC) from the manual lane's records; the replaced 11 Dec post is kept as `earlierSubmissionPosts` (from the record's `ganti` field), so the README still lists it as history.
- README ×2: ▶︎ header and "Watch" now play v2 ("90 s, narrated and captioned"); dated list gains the 12 Dec submission post.
- `docs/hantar/HANTAR.md` re-filled: the repository is now public, so the GitHub field and socials carry https://github.com/aimanmalib/sharefeed; X submission post = the v2 post.
- `tests/readme-sources.test.ts`: new check that the head quotes the recorded video length and the current submission post is listed; 6 red on the old README, green after.

## 2026-12-13 01:15 MYT — P8: submission recorded, outside callers counted again
- The manual lane submitted the Sharefeed form response at 12 Dec 17:06 UTC (track Programmable Stock Markets, Base Sepolia
  Testnet, submission post 2131698618382119074; form answered «Your final submission has been received.»). Recorded in
  `evidence/submission.json`; the edit link and screenshot stay outside the repo (owner's account).
- `count-outside-callers.py --out evidence/traction-base-sepolia-after-submit.json` at block 70,867,928: 0 outside callers,
  project wallet 1 (2 txs). `evidence/traction-base-sepolia.json` is left as the count the submitted form quotes, so
  `docs/hantar/HANTAR.md` stays the submitted text. README ×2 quote both; `tests/after-submit.test.ts` ties them to the records.
