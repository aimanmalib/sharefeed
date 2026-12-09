# Sharefeed

Multiplier-aware share prices for B20 tokenized stocks on Base.

A B20 token's price is the price of one token, and one token can stand for more than one share once dividends or splits
change its multiplier. Sharefeed turns a token price into a share-equivalent price (token price ÷ multiplier), warns before
a scheduled multiplier update takes effect, and keeps a time-weighted share price that does not jump when the multiplier does.

Status: work in progress. Live demo: https://sharefeed.sasateguh.com (English) · https://sharefeed.sasateguh.com/ms/ (Bahasa Melayu).
The site reads Base mainnet from your browser (read only); the Sharefeed contracts run on Base Sepolia (testnet).
