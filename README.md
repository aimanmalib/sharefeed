<p align="center"><img src="apps/web/public/logo.svg" width="112" height="112" alt="Sharefeed"></p>

<h1 align="center">Sharefeed</h1>

<p align="center"><img src="https://img.shields.io/badge/network-Base%20Sepolia-ff2f00" alt="Network: Base Sepolia"> <img src="https://img.shields.io/badge/tests-285%20vitest%20%C2%B7%2045%20forge-181818" alt="Tests: 285 vitest, 45 forge"> <img src="https://img.shields.io/badge/licence-MIT-181818" alt="Licence: MIT"></p>

<p align="center"><b>Share-equivalent prices for B20 tokenized stocks on Base, as a feed your contract already knows how to read.</b> · <i>Harga setara saham untuk token saham B20 di Base, dalam bentuk suapan yang kontrak anda sudah tahu baca.</i><br>
<a href="https://sharefeed.sasateguh.com"><b>live demo</b></a> · <a href="https://youtu.be/2SVrwqV0M5M">▶︎ video, 90 s</a> · <a href="content/judge-pack.pdf">Judge pack (PDF, 2 pages)</a> · <a href="#run-it">Run it</a> · <a href="#tests-and-evidence">Tests and evidence</a> · <a href="#limits">Limits</a> · <a href="README.ms.md">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

On 20 Nov 2026 the SNDKc multiplier went from 1 to 8 and the Coinbase SNDK feed moved × 0.933, not × 0.125: the feed prices one token, so one share costs the answer ÷ 8.

Built for Stocks Maxxing Season on Base, Programmable Stock Markets track.

<p align="center"><img src="evidence/shots/live-webkit-iphone13-en.jpg" width="300" alt="The live Sharefeed site on an iPhone 13 (WebKit), light mode, reading SNDKc from Base mainnet: token price, multiplier 8 and the share-equivalent price"> <img src="evidence/shots/live-webkit-iphone13-en-dark.jpg" width="300" alt="The same live page in dark mode on an iPhone 13 (WebKit): the SNDKc token price divided by its multiplier 8 gives the share-equivalent price"></p>

## Judges in 2 minutes

- **Watch:** [demo video on YouTube, 90 s, narrated and captioned](https://youtu.be/2SVrwqV0M5M): the live site reading
  Base mainnet, the TWAP across the SNDKc 1 → 8 split, and real `cast call`s on the Base Sepolia contracts.
- **Try:** [sharefeed.sasateguh.com](https://sharefeed.sasateguh.com): pick a token; every number is read from Base mainnet in
  your browser.
- **Check on chain:** [ShareFeed SNDKc on Blockscout](https://base-sepolia.blockscout.com/address/0x83d4d839d3cba3d66c86ed38a18aca291e87be3a)
  and the two `cast call` lines under [Live contracts](#live-contracts-base-sepolia-chain-84532).
- **Run the tests:** `pnpm install && pnpm test && (cd contracts && forge test)`, see [Run it](#run-it).
- **Use the SDK:** `npm i https://github.com/aimanmalib/sharefeed/releases/download/v0.1.0/sharefeed-sdk-0.1.0.tgz` (GitHub release v0.1.0; not on npm), then
  `import { toSharePrice, readToken } from "@sharefeed/sdk"`.
- **What is new here:** `Ravenium22/erc8056-toolkit` and `lopeselio/base-stocks` give the ERC-8056 interface, a pending-change
  rule and the feed list. Sharefeed adds the measured answer that the Coinbase feeds price one token, a drop-in
  AggregatorV3 that divides by the live multiplier, a guard for the hours before a scheduled change, and a TWAP that
  stays continuous across a split.
- **For agents:** a [read-only Bankr skill file](content/bankr/sharefeed/SKILL.md), offered to the Bankr skills catalog in
  [pull request #923](https://github.com/BankrBot/skills/pull/923) (open).

### How this entry meets the three judging criteria

**Traction, 50 % (real usage, verified onchain).** On 12 Dec 2026 at Base Sepolia block 70,698,622, **0** wallets outside
the project had called `checkpoint()` on the three ShareTwap contracts. Every call so far came from the project's own
wallets (listed in `config/sharefeed.json` under `sepoliaDemo.projectWallets`); they are project work and are left out.
Nobody was paid, rewarded or asked to call. Anyone can repeat the count with
`python3 scripts/chain/count-outside-callers.py`; the result is saved in
[evidence/traction-base-sepolia.json](evidence/traction-base-sepolia.json), and the live site shows the same counter.
Counted again after the form was submitted, at block 70,867,928 (12 Dec 2026 17:10 UTC): still **0** outside
callers ([evidence/traction-base-sepolia-after-submit.json](evidence/traction-base-sepolia-after-submit.json)).
Sharefeed is infrastructure with no token and no fees, so it has no volume and no holders to report.

**Product, 25 % (utility, creativity, execution).** One measured fact drives the product: the Coinbase stock feeds on Base
price one token, not one share. Sharefeed turns that into a drop-in AggregatorV3 feed, a guard for the hours before a
scheduled multiplier change, and a TWAP that stays continuous across a split. Eleven contracts on Base Sepolia are verified
on Sourcify, the contracts have 100 % line coverage, and the site is tested on WebKit iPhone 13 in English and Bahasa Melayu.

**Build in public, 25 % (dated progress posts and community growth).** The dated posts are listed under
[Build in public](#build-in-public), and every build step is logged with its date in [docs/BUILD-LOG.md](docs/BUILD-LOG.md).

## The problem

A Coinbase B20 token on Base is a tokenized stock that follows ERC-8056. Its balance is counted in tokens, and a
multiplier (`uiMultiplier()`, 18 decimals) says how many shares one token stands for. The multiplier starts at 1 and
moves when the issuer passes on a dividend or a split. SNDKc is now at 8; NVDAc, JNJc and PMc sit a little above 1
after dividends.

That breaks any contract that treats a token price as a share price. A lending market, a vault or a payout contract
that reads the Coinbase price feed and assumes "one token = one share" is off by the multiplier, and after a split it
is off by a factor of 8 overnight. A time-weighted average of the share price breaks too: the average mixes prices in
old shares with prices in new shares and returns a number that matches neither. Worse, a scheduled change applies by
time alone. We measured it on SNDKc: the first block at `effectiveAt` reads the new multiplier and emits no log, so a
contract that waits for an event never sees it.

## What Sharefeed does

Sharefeed is three small pieces that do one job: turn a B20 token price into a share-equivalent price that integrators
can trust across corporate actions.

- **`ShareFeed` (Solidity).** One contract per token. It reads the token's price feed and the token's live
  `uiMultiplier()`, and answers `latestRoundData()` with `answer × 1e18 / uiMultiplier`, rounded down. It speaks the
  Chainlink `AggregatorV3Interface`, so an existing integration swaps the feed address and keeps its code. It reverts by
  name on a stale price (`StalePrice`), a price at or below zero (`NonPositivePrice`) or a zero multiplier.
  `pendingAction()` returns whether a multiplier change is scheduled, the current and next value, `effectiveAt` and the
  seconds left. `assertNoActionWithin(window)` lets a protocol refuse to open positions in the last hours before a change.
- **`ShareTwap` (Solidity).** A ring buffer of checkpoints that accumulates the *token* price over time and converts with
  the multiplier in force now. A window that crosses a 1 → 8 change therefore returns a split-adjusted average in current
  shares instead of a blend of two units. `consult(window)` gives the share TWAP; `consultTokenPrice(window)` gives the raw
  token TWAP for comparison.
- **`@sharefeed/sdk` (TypeScript, viem).** The same rules and rounding off chain: `toSharePrice`, `pendingAction`,
  `readToken` (one Multicall3 request), `readShareFeed`, and `replayTwap` for charts. Token prices and share prices are
  separate branded types, so one cannot be passed where the other is expected. Contract and SDK assert the same test
  vectors file (`evidence/vectors.json`).

The demo site reads Base mainnet straight from your browser (read only, public RPC, rate limited) and shows each token's
price, multiplier, share-equivalent price and any scheduled change. It also reads the Sharefeed contracts on Base Sepolia
and lets a visitor call `checkpoint()` from their own wallet if they want to; there is no relayer and no reward.

## The question we answered on chain

`lopeselio/base-stocks` left open whether the Coinbase stock feeds on Base price one token or one share. SNDKc settles
it. The last feed round before the change read 759.84; the first round after read 709.22. A per-share feed would have
dropped to about 95. The pool price moved the same way as the feed, with no 8× step. Full numbers, blocks and
transactions are in [the research note](docs/RESEARCH.md) and the raw reads in `evidence/mainnet-p1.json`; the decision is
[ADR 0002](docs/decisions/0002-feed-is-per-token.md).

The same recording showed a trap in the obvious "is a change pending?" check. SNDKc still reports `newUIMultiplier` = 8
with an `effectiveAt` in the past, so `newUIMultiplier != 0` says "pending" forever. Sharefeed treats a change as pending
only when `effectiveAt` is in the future **and** the new multiplier differs from the current one.

## Live contracts (Base Sepolia, chain 84532)

Base Sepolia has no B20 tokens, so the demo deploys mock B20 tokens and mock feeds with the same ERC-8056 interface.
Their values are copied from Base mainnet by the project's own mirror wallet. That is project work, not usage.
All eleven contracts are verified on Sourcify (exact match, `evidence/sourcify-base-sepolia.json`).

| Token | ShareFeed | ShareTwap |
|---|---|---|
| SNDKc (multiplier 8) | [`0x83d4…be3a`](https://base-sepolia.blockscout.com/address/0x83d4d839d3cba3d66c86ed38a18aca291e87be3a) | [`0x1a38…7826`](https://base-sepolia.blockscout.com/address/0x1a380f4e13cf044eae45f60278c642aa006d7826) |
| NVDAc (multiplier 1.000538) | [`0xc92f…bc91`](https://base-sepolia.blockscout.com/address/0xc92f17ebd6cf4dfe6c84fd7909855097c881bc91) | [`0xf1b0…03be`](https://base-sepolia.blockscout.com/address/0xf1b06077b8467c9d57a2eab32daf979a5d5003be) |
| SNDKc replay (1 → 8 scheduled for 11 Dec 2026 15:48 UTC) | [`0xfc4e…cc59`](https://base-sepolia.blockscout.com/address/0xfc4ec10d2b9103df0bcc8d593cf4dfdbee88cc59) | [`0x0a47…81c7`](https://base-sepolia.blockscout.com/address/0x0a47947f586af2a6367c1fafbe93c678fa9e81c7) |

The replay token repeats the SNDKc split on a timer, so the warning and the TWAP behaviour can be watched happen. All
addresses, including the mock tokens and feeds, are in [deployments/base-sepolia.json](deployments/base-sepolia.json).

```sh
cast call 0x83d4d839d3cba3d66c86ed38a18aca291e87be3a \
  "latestRoundData()(uint80,int256,uint256,uint256,uint80)" --rpc-url https://sepolia.base.org
cast call 0xfc4ec10d2b9103df0bcc8d593cf4dfdbee88cc59 \
  "pendingAction()(bool,uint256,uint256,uint256,uint256)" --rpc-url https://sepolia.base.org
```

## Run it

You need Node 22, pnpm and Foundry.

```sh
git clone --recurse-submodules https://github.com/aimanmalib/sharefeed.git && cd sharefeed
pnpm install
pnpm test                          # vitest: SDK, config, evidence, site
(cd contracts && forge test)       # Solidity: ShareFeed, ShareTwap, shared vectors
pnpm --filter @sharefeed/web dev   # demo site on http://localhost:5173
```

`bash scripts/gerbang-ujian.sh` runs the whole gate in one command: typecheck, vitest, forge, line coverage of
`contracts/src` and the Playwright checks of the site. It fails when vitest or forge collects zero tests.

Every value that may change lives in `config/`: the warning window and staleness limit (`sharefeed.json`), the demo
tokens and feed addresses (`tokens.json`), RPC hosts and selectors, and every line of site text in English and Bahasa
Melayu (`i18n/en.json`, `i18n/ms.json`).

## Build in public

Posts from the owner's X account, copied from the posting log by `scripts/hantar/copy-bip-urls.py` into
[evidence/build-in-public.json](evidence/build-in-public.json):

- 10 Dec 2026: [public demo live, six Sharefeed contracts verified on Base Sepolia](https://x.com/aimanmalib_/status/2130890681745105206)
- 11 Dec 2026: [SNDKc reads 8, so one token holds 8 shares; Sharefeed serves the price of one share](https://x.com/aimanmalib_/status/2131366255726837800)
- 11 Dec 2026, first submission post with the silent demo video (83.6 s): [the Coinbase feed read 709.22 for SNDKc after the change to 8, not about 95](https://x.com/aimanmalib_/status/2131396605228282008)
- 12 Dec 2026: [a lending market reading the SNDKc feed as a share price would have been off by 8x; Sharefeed divides by the live multiplier and has a `pendingAction()` check](https://x.com/aimanmalib_/status/2131630473684349191)
- 12 Dec 2026, submission post with the narrated demo video (90.1 s): [the Coinbase SNDK feed prices one token; since 20 Nov one SNDKc token stands for 8 shares, and Sharefeed returns the price per share](https://x.com/aimanmalib_/status/2131698618382119074)

Submitted on 12 Dec 2026 at 17:06 UTC through the official form, track Programmable Stock Markets, deployment Base
Sepolia Testnet ([evidence/submission.json](evidence/submission.json)).

## Tests and evidence

Latest gate run on Depot CI (run `tsbfd5x3kr`, 11 Dec 2026), on the tree of this commit:

| Check | Result |
|---|---|
| vitest | 285 tests in 29 files, all passed |
| forge | 45 tests in 6 suites, all passed |
| `contracts/src` line coverage | 100 % (gate minimum 95 %) |
| Playwright (WebKit iPhone 13, WebKit 320 px, Chromium 1440) | 12 passed |

The mainnet recording behind the per-token answer is replayed offline by `tests/evidence-p1.test.ts`, so the tests do not
touch the network. The deployment record is checked by `tests/deployment-sepolia.test.ts`. Decisions, each with a
rollback path, are in [docs/decisions/](docs/decisions/), and a dated log of what was built and measured is in
[docs/BUILD-LOG.md](docs/BUILD-LOG.md). The demo video file is also kept in the repo:
[evidence/video/sharefeed-demo.mp4](evidence/video/sharefeed-demo.mp4).

## Limits

- Testnet only. There is no Sharefeed contract on Base mainnet; mainnet is read, never written.
- The Sepolia tokens and feeds are mocks fed by the project's mirror wallet. `checkpoint()` calls from project wallets are
  project work and are not counted as usage.
- `getRoundData()` for past rounds reverts (`HistoricalRoundsUnsupported`): a past token round cannot be paired with the
  multiplier that applied at that moment.
- `ShareTwap` only knows prices it was given at checkpoints. There is no keeper; anyone may call `checkpoint()`.
- Stock feeds update on trading days. Over a weekend the answer ages, and past the staleness limit the feed reverts on
  purpose.
- Not audited. No trading, lending, swaps or token transfers anywhere in the code.
- The SDK is not on npm; install it from the GitHub release tarball (see [Judges in 2 minutes](#judges-in-2-minutes)).
- Unofficial: an independent project with no link to Base, Coinbase, Bankr or any issuer.

## Credits

Built on ideas and code from MIT projects, credited in [NOTICE](NOTICE): `Ravenium22/erc8056-toolkit` (the
pending-change rule and the stale-oracle pattern) and `lopeselio/base-stocks` (B20 and feed addresses on Base).

## Licence

MIT. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

## Work with Sasa Teguh

I built this project. I run [Sasa Teguh](https://sasateguh.com), a studio in Malaysia that builds websites found on Google and in AI answers, and sets up systems like this one for businesses.

[Book a call](https://sasateguh.com/book) · hello@sasateguh.com · [More from Sasa Teguh](https://github.com/sasateguh)
