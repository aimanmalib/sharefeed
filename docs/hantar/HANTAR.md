# Submission form: Stocks Maxxing Season (Sharefeed)

Filled on 12 Dec 2026 by `scripts/hantar/fill-form.mjs` from `content/hantar/HANTAR.template.md` and the records in `evidence/` (repository visibility at fill time: public). Edit the template, then run the script again.

One section for each field of the final submission form, in the order the form asks for them (form read on 9 December 2026).
The form is filled once, in a browser, from the owner's own account, the same identity as X @aimanmalib_. Sharefeed is a
separate entry from Pegang, in a different track.

A section that opens with a fenced block is pasted as written, line breaks kept; otherwise the first paragraph is the value and
the rest is guidance for the person filling the form. `(empty)` means the field is left blank. A value in braces, such as
`{legal_name}`, is filled by the person filling the form; it is never stored in this repository.

## Legal name

{legal_name}

From the owner's fact register on the day. Never stored in the repo.

## Telegram handle

{telegram_handle}

From the owner's fact register on the day. Never stored in the repo.

## Twitter handle

@aimanmalib_

## Project name

Sharefeed

## One liner

Sharefeed is a per-share price feed for Coinbase tokenized stocks on Base. The Coinbase feed prices one token, and since 20 Nov one SNDKc token stands for 8 shares. Contracts read Sharefeed through the Chainlink interface they already use.

## Project socials

https://x.com/aimanmalib_ · https://github.com/aimanmalib/sharefeed

Filled by `scripts/hantar/fill-form.mjs`: the X profile, plus the repository link only while the repository is public.

## Builder Code

bc_bhch2dwq

Every Base Sepolia transaction from the project's deployer and mirror wallets carries this code as an ERC-8021 suffix.

## Entry type

Build New

## Primary Base track

Programmable Stock Markets

## Final Partner

Bankr

Sharefeed ships a read-only Bankr skill file in its repository (`content/bankr/sharefeed/SKILL.md`) and has offered it to the Bankr
skills catalog in a pull request: https://github.com/BankrBot/skills/pull/923 (open, not yet reviewed). Choosing Bankr in this
field is a form option, not a claim that Bankr reviewed or supports Sharefeed.

## Deployment status

Base Sepolia Testnet (not judged less favorably)

The contracts are on Base Sepolia only; Base mainnet is read, never written. Do not tick Live on Base Mainnet.

## Tokenized Stocks Integrated

```
NVDAc, SNDKc
Other: JNJc, PMc (multiplier and scheduled-change reads on Base mainnet)
```

Tick NVDAc and SNDKc. Type the second line, without "Other:", into the Other box.

## Contract addresses on Base

Base Sepolia (testnet, all verified on Sourcify): ShareFeed SNDKc 0x83d4d839d3cba3d66c86ed38a18aca291e87be3a · ShareFeed NVDAc 0xc92f17ebd6cf4dfe6c84fd7909855097c881bc91 · ShareFeed SNDKc replay 0xfc4ec10d2b9103df0bcc8d593cf4dfdbee88cc59 · ShareTwap 0x1a380f4e13cf044eae45f60278c642aa006d7826, 0xf1b06077b8467c9d57a2eab32daf979a5d5003be, 0x0a47947f586af2a6367c1fafbe93c678fa9e81c7. Not deployed on Base mainnet.

## Project token and pool

N/A

Sharefeed has no token and no pool.

## Token launch date

(empty)

Optional field. Sharefeed has no token.

## Project Details

```
(i) Developers who build contracts on top of Coinbase B20 tokenized stocks: lending markets, vaults, payout and index contracts. A B20 token counts tokens, and its multiplier says how many shares one token stands for. The Coinbase feeds on Base price one token. We measured it on SNDKc: on 20 Nov 2026 its multiplier went from 1 to 8 and the feed moved from 759.84 to 709.22, not to about 95. A contract that treats the feed as a share price is off by the multiplier, a TWAP that spans the change mixes two units, and the change applies by time alone with no log.

(ii) Sharefeed answers in the interface those contracts already read. ShareFeed is a Chainlink AggregatorV3 feed that returns token price × 1e18 ÷ the live multiplier, reverts by name on a stale or non-positive price, and exposes pendingAction() and assertNoActionWithin(window) so a protocol can pause before a scheduled change. ShareTwap keeps a TWAP that stays continuous across a 1 → 8 split. A TypeScript SDK applies the same rules off chain, checked against one shared test-vector file. The pending rule avoids a trap we recorded: SNDKc still reports newUIMultiplier = 8 with a past effectiveAt.

(iii) Built during the Quest. 9 Dec: on-chain research answering "per token or per share", ShareFeed and ShareTwap with 45 Solidity tests at 100 % line coverage, the SDK, and 11 contracts on Base Sepolia verified on Sourcify, including a replay token that repeats the SNDKc 1 → 8 change on 11 Dec. 10 Dec: daily mirror of mainnet feed values to Sepolia and the public demo site in English and Bahasa Melayu.

(iv) Sharefeed reads the B20 contracts on Base mainnet (uiMultiplier, newUIMultiplier, effectiveAt) for NVDAc, SNDKc, JNJc and PMc, and the Coinbase NVDA and SNDK price feeds. The demo site does these reads live from the visitor's browser. On Base Sepolia, mock B20 tokens and feeds carry the same interface and values mirrored from mainnet, and the Sharefeed contracts read them exactly as they would read mainnet.
```

## Core metrics and analytics source

```
Quest period: 5 Nov to 12 Dec 2026. Sharefeed is infrastructure: it has no token, no trading and no fees, so there is no volume and there are no holders.
- Contracts: 11 on Base Sepolia since 9 Dec (6 Sharefeed contracts: 3 ShareFeed and 3 ShareTwap; 5 mocks: 3 B20 tokens and 2 price feeds; all verified on Sourcify).
- checkpoint() calls on ShareTwap from wallets outside the project: 0 (counted at block 70,698,622 on 12 Dec 2026). Calls from the project's two wallets are project work and are left out; the wallets are listed on the site.
- Tests: 45 Solidity tests (100 % line coverage of the contracts) and 285 TypeScript tests, run on every change.
Sources: https://sharefeed.sasateguh.com (honest counter section) · https://base-sepolia.blockscout.com/address/0x0a47947f586af2a6367c1fafbe93c678fa9e81c7 · https://github.com/aimanmalib/sharefeed
```

`0` and `70,698,622` are filled by `scripts/hantar/fill-form.mjs` from
`evidence/traction-base-sepolia.json`, which `scripts/chain/count-outside-callers.py` writes. Run the counter again on the day
the form is sent; the project's own wallets are never counted. While the repository is private the last source (the repo
link) is dropped, because the site is already the first source.

## Live product URL

https://sharefeed.sasateguh.com

## GitHub repo or technical docs

https://github.com/aimanmalib/sharefeed

Filled by `scripts/hantar/fill-form.mjs` at the moment the form is prepared: the repository URL only when
`gh repo view aimanmalib/sharefeed` reports the repository as public, otherwise the public docs site https://sharefeed.sasateguh.com. A private
repository link would show a judge a 404.

## X submission post URL

https://x.com/aimanmalib_/status/2131698618382119074

The owner's X post with the demo video attached and the @buildonbase tag; text in [POS-HANTAR.md](POS-HANTAR.md).
Filled from `evidence/build-in-public.json` once the post is recorded; until then the slot stays as it is.

## Top 3 Build in Public progress posts

https://x.com/aimanmalib_/status/2131630473684349191
https://x.com/aimanmalib_/status/2131366255726837800
https://x.com/aimanmalib_/status/2130890681745105206

Filled from `evidence/build-in-public.json` (copied from the posting records by `scripts/hantar/copy-bip-urls.py`): the sent
progress posts, newest first, at most three. The submission post is not one of them. If fewer than three were sent, the ones
that were sent are pasted; no link is ever typed by hand.

## Support needed

A security review of ShareFeed and ShareTwap before they move to Base mainnet, and introductions to teams building lending markets or vaults on B20 tokenized stocks who could read a share-equivalent feed.

## Contact details consent

Yes

## Official Rules read

Yes

## Conditions accepted

Yes, I have read and accept the above conditions

A tick box with this one option. Sharefeed enables no trading for anyone, including U.S. users.
