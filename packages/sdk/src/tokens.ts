// Token list parsing for config/tokens.json. Pure: the caller passes the parsed JSON.

export type Address = `0x${string}`;

export interface TokenEntry {
  symbol: string;
  ticker: string;
  address: Address;
  /** Chainlink AggregatorV3 price feed for this token, when one is documented. */
  feed?: Address;
}

export interface TokenList {
  chainId: number;
  tokens: TokenEntry[];
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function fail(msg: string): never {
  throw new Error(`token list: ${msg}`);
}

/** Validate the token list shape; throws a named error on the first problem. */
export function parseTokenList(raw: unknown): TokenList {
  if (typeof raw !== "object" || raw === null) fail("not an object");
  const obj = raw as Record<string, unknown>;
  if (!Number.isInteger(obj.chainId) || (obj.chainId as number) <= 0) fail("chainId must be a positive integer");
  if (!Array.isArray(obj.tokens) || obj.tokens.length === 0) fail("tokens must be a non-empty array");
  const seen = new Set<string>();
  const tokens = obj.tokens.map((t: unknown, i: number): TokenEntry => {
    const e = t as Record<string, unknown>;
    if (typeof e?.symbol !== "string" || e.symbol === "") fail(`tokens[${i}].symbol missing`);
    if (typeof e.ticker !== "string" || e.ticker === "") fail(`tokens[${i}].ticker missing`);
    if (typeof e.address !== "string" || !ADDRESS.test(e.address)) fail(`tokens[${i}].address is not a 20-byte hex address`);
    if (e.feed !== undefined && (typeof e.feed !== "string" || !ADDRESS.test(e.feed))) {
      fail(`tokens[${i}].feed is not a 20-byte hex address`);
    }
    const key = e.address.toLowerCase();
    if (seen.has(key)) fail(`tokens[${i}].address duplicated`);
    seen.add(key);
    const entry: TokenEntry = { symbol: e.symbol, ticker: e.ticker, address: e.address as Address };
    if (e.feed !== undefined) entry.feed = e.feed as Address;
    return entry;
  });
  return { chainId: obj.chainId as number, tokens };
}
