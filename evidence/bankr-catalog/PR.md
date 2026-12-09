## What it answers

Sharefeed reads Coinbase B20 tokenized stocks on Base (chain id 8453). The price feeds for these tokens price one token (not one share), and a
token's `uiMultiplier()` says how many shares one token stands for. The skill lets an agent answer:

- what one share-equivalent of a stock such as SNDKc or NVDAc costs: feed answer × 1e18 / `uiMultiplier()`
- what a token's multiplier is now, and whether a multiplier change is scheduled (only when `effectiveAt > now` and
  `newUIMultiplier != uiMultiplier`)
- how to read the Sharefeed contracts on Base Sepolia, which return the same share-equivalent price as an AggregatorV3 feed

Every answer quotes the feed's `updatedAt` time and links the token on Basescan.

## Safety

- Read-only: the skill only makes `eth_call` reads on the public Base RPC (at most one request every 400 ms; stop on 429 or 403).
- No key, no account, no wallet signature. It never builds, signs or sends a transaction, and never asks for a private key.
- No trading, swaps, orders, lending or links to trading venues. No advice: it never says whether to buy, sell or hold.
- Sharefeed is an independent open-source project and is not affiliated with or endorsed by Bankr, Coinbase, Base or any
  company whose stock is referenced.

## Files

- `sharefeed/SKILL.md`: front matter, addresses, calls, how to answer, what the skill does not do, an example
- `sharefeed/catalog.json`: provider, demo, setup and install (schemaVersion 1, slug = folder name)
- `sharefeed/logo.svg`: the Sharefeed mark
- `README.md`: one row at the end of the Available Skills table

## Tested

The calls named in `SKILL.md` were made with `cast call` on Base mainnet and Base Sepolia; the site
https://sharefeed.sasateguh.com runs the same reads in the browser.
