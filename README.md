# Sharefeed

Multiplier-aware share prices for B20 tokenized stocks on Base.

A B20 token's price is the price of one token, and one token can stand for more than one share once dividends or splits
change its multiplier. Sharefeed turns a token price into a share-equivalent price (token price ÷ multiplier), warns before
a scheduled multiplier update takes effect, and keeps a time-weighted share price that does not jump when the multiplier does.

Status: work in progress. Contracts and demo run on Base Sepolia (testnet).
