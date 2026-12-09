// P1 spike: read-only Base mainnet measurements for Sharefeed. No transactions, no keys.
// Run: node scripts/spike/p1-mainnet.ts  (Node 22 strips types). Writes evidence/mainnet-p1.json.
// For each token with a feed: find the multiplier-change block by bisection over archive eth_call, record the token's
// logs in that block, and sample the Chainlink feed + multiplier around it. Then answer: is the feed per token or per share?
import { readFileSync, writeFileSync } from "node:fs";
import { abiString, createRpc, firstBlockWhere, hex, lastBlockAtOrBefore, signedWord, word } from "./rpc.ts";

const root = new URL("../../", import.meta.url);
const cfg = JSON.parse(readFileSync(new URL("config/sharefeed.json", root), "utf8"));
const tokens = JSON.parse(readFileSync(new URL("config/tokens.json", root), "utf8"));
const net = cfg.rpc.baseMainnet;
const sel = { ...cfg.selectors, ...cfg.feedSelectors } as Record<string, string>;
const rpc = createRpc({ minIntervalMs: cfg.rpc.minIntervalMs, max429Retries: cfg.rpc.max429Retries });

const call = async (url: string, to: string, data: string, block: number | "latest"): Promise<string> =>
  (await rpc(url, "eth_call", [{ to, data }, typeof block === "number" ? hex(block) : block])) as string;
const u256 = async (to: string, s: string, block: number) => word(await call(net.archive, to, sel[s]!, block), 0);
// Before a token's first mint its precompile reverts: record null instead of failing the run.
const u256OrNull = (to: string, s: string, block: number) => u256(to, s, block).then((v) => v.toString(), () => null);
const tsCache = new Map<number, number>();
async function blockTs(b: number): Promise<number> {
  const hit = tsCache.get(b);
  if (hit !== undefined) return hit;
  const blk = (await rpc(net.archive, "eth_getBlockByNumber", [hex(b), false])) as { timestamp: string };
  const t = Number(BigInt(blk.timestamp));
  tsCache.set(b, t);
  return t;
}

interface RoundData { roundId: string; answer: string; startedAt: number; updatedAt: number; answeredInRound: string }
const decodeRound = (d: string): RoundData => ({
    roundId: word(d, 0).toString(),
    answer: signedWord(d, 1).toString(),
    startedAt: Number(word(d, 2)),
    updatedAt: Number(word(d, 3)),
    answeredInRound: word(d, 4).toString(),
});
const roundAt = async (feed: string, block: number) => decodeRound(await call(net.archive, feed, sel.latestRoundData!, block));
const roundById = async (feed: string, id: bigint, block: number) =>
  decodeRound(await call(net.archive, feed, `${sel.getRoundData}${id.toString(16).padStart(64, "0")}`, block));

async function gecko(path: string): Promise<unknown> {
  await new Promise((r) => setTimeout(r, cfg.spike.geckoMinIntervalMs));
  const res = await fetch(`${cfg.spike.geckoTerminal}${path}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`geckoterminal ${path}: HTTP ${res.status}`);
  return res.json();
}

// Best effort: hourly OHLCV (USD, per token) of the token's most liquid pool around the change.
async function poolCandles(token: string, aroundTs: number) {
  try {
    const pools = (await gecko(`/networks/base/tokens/${token}/pools?page=1`)) as {
      data: { attributes: { address: string; name: string; reserve_in_usd: string }; relationships: { base_token: { data: { id: string } } } }[];
    };
    const p = pools.data[0];
    if (!p) return { error: "no pool listed" };
    const side = p.relationships.base_token.data.id.toLowerCase().endsWith(token.toLowerCase()) ? "base" : "quote";
    const o = (await gecko(
      `/networks/base/pools/${p.attributes.address}/ohlcv/hour?before_timestamp=${aroundTs + 6 * 3600}&limit=12&currency=usd&token=${side}`,
    )) as { data: { attributes: { ohlcv_list: number[][] } } };
    return {
      source: `GeckoTerminal pool ${p.attributes.address} (${p.attributes.name})`,
      candles: o.data.attributes.ohlcv_list
        .map(([t, open, high, low, close, vol]) => ({ t, open, high, low, close, volumeUsd: vol }))
        .sort((a, b) => a.t! - b.t!),
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

type Log = { topics: string[]; data: string; transactionHash: string; logIndex: string };
// Token logs in one block, first logs host that answers. Holder topics are not kept (only topic0 + counts).
async function logsAt(address: string, block: number) {
  for (const url of net.logs as string[]) {
    try {
      const logs = (await rpc(url, "eth_getLogs", [{ fromBlock: hex(block), toBlock: hex(block), address }])) as Log[];
      return {
        logsHost: new URL(url).host,
        logs: logs.map((l) => ({ logIndex: Number(l.logIndex), topic0: l.topics[0], topics: l.topics.length, transactionHash: l.transactionHash, dataBytes: (l.data.length - 2) / 2 })),
      };
    } catch (e) {
      console.error(`getLogs on ${url} failed: ${(e as Error).message}`);
    }
  }
  return { logsHost: null, logs: [] };
}

async function measure(t: { symbol: string; address: string; feed: string }, head: number) {
  console.error(`${t.symbol}: bisecting multiplier change…`);
  const current = await u256(t.address, "uiMultiplier", head);
  const changeBlock = await firstBlockWhere(net.historyStartBlock, head, async (b) => {
    const d = await call(net.archive, t.address, sel.uiMultiplier!, b).catch(() => "0x");
    return d.length >= 66 && word(d, 0) === current;
  });
  const before = await u256(t.address, "uiMultiplier", changeBlock - 1);
  const [tsBefore, tsChange] = [await blockTs(changeBlock - 1), await blockTs(changeBlock)];
  const changeLogs = await logsAt(t.address, changeBlock);
  const state = async (b: number) => ({
    uiMultiplier: (await u256(t.address, "uiMultiplier", b)).toString(),
    newUIMultiplier: (await u256(t.address, "newUIMultiplier", b)).toString(),
    effectiveAt: Number(await u256(t.address, "effectiveAt", b)),
  });
  console.error(`${t.symbol}: change at ${changeBlock}; sampling feed…`);
  const samples = [];
  for (const off of cfg.spike.sampleOffsetsSeconds as number[]) {
    const target = tsChange + off;
    if (target > (await blockTs(head))) continue;
    const block =
      off === 0 ? changeBlock : await lastBlockAtOrBefore(target, net.historyStartBlock, head, blockTs);
    samples.push({
      offsetSeconds: off,
      block,
      timestamp: await blockTs(block),
      uiMultiplier: await u256OrNull(t.address, "uiMultiplier", block),
      round: await roundAt(t.feed, block),
    });
  }
  // The feed's own rounds: the last one published before the change and the next few after it.
  const lastBefore = await roundAt(t.feed, changeBlock - 1);
  const rounds = [{ ...lastBefore, note: "latest round at change block - 1" }];
  for (let i = 1; i <= cfg.spike.roundsAfterChange; i++) {
    rounds.push({ ...(await roundById(t.feed, BigInt(lastBefore.roundId) + BigInt(i), head)), note: `round +${i}` });
  }
  // Scheduled change: find the block where newUIMultiplier first showed the new value (the announcement).
  let schedule: Record<string, unknown> | null = null;
  const after = await u256(t.address, "effectiveAt", changeBlock);
  if (after > 0n) {
    const sb = await firstBlockWhere(net.historyStartBlock, changeBlock, async (b) => {
      const d = await call(net.archive, t.address, sel.newUIMultiplier!, b).catch(() => "0x");
      return d.length >= 66 && word(d, 0) === current;
    });
    const sLogs = await logsAt(t.address, sb);
    schedule = { block: sb, timestamp: await blockTs(sb), leadSeconds: tsChange - (await blockTs(sb)), stateAtBlock: await state(sb), ...sLogs };
  }
  const descr = abiString(await call(net.archive, t.feed, sel.description!, head));
  const feedDecimals = Number(word(await call(net.archive, t.feed, sel.decimals!, head), 0));
  return {
    symbol: t.symbol,
    token: t.address,
    feed: { address: t.feed, description: descr, decimals: feedDecimals },
    change: {
      block: changeBlock,
      timestamp: tsChange,
      previousBlockTimestamp: tsBefore,
      uiMultiplierBefore: before.toString(),
      uiMultiplierAfter: current.toString(),
      stateBefore: await state(changeBlock - 1),
      stateAfter: await state(changeBlock),
      ...changeLogs,
    },
    schedule,
    rounds,
    headRound: await roundAt(t.feed, head),
    stateAtHead: await state(head),
    samples,
    pool: await poolCandles(t.address, tsChange),
  };
}

const head = Number(BigInt((await rpc(net.primary, "eth_blockNumber", [])) as string));
const headTs = await blockTs(head);
const results = [];
for (const t of tokens.tokens.filter((x: { feed?: string }) => x.feed)) results.push(await measure(t, head));
// Pending-rule check on every listed token at the same head block.
const pendingCheck = [];
for (const t of tokens.tokens as { symbol: string; address: string }[]) {
  pendingCheck.push({
    symbol: t.symbol,
    uiMultiplier: (await u256(t.address, "uiMultiplier", head)).toString(),
    newUIMultiplier: (await u256(t.address, "newUIMultiplier", head)).toString(),
    effectiveAt: Number(await u256(t.address, "effectiveAt", head)),
  });
}
const out = {
  $comment: "Recorded by scripts/spike/p1-mainnet.ts (read-only eth_call / eth_getLogs on public Base RPC). Tests read this file offline. Analysis: docs/RESEARCH.md.",
  chainId: net.chainId,
  recordedAt: new Date().toISOString(),
  head: { block: head, timestamp: headTs },
  hosts: Object.fromEntries(rpc.requests),
  tokens: results,
  pendingCheck,
};
writeFileSync(new URL("evidence/mainnet-p1.json", root), `${JSON.stringify(out, null, 2)}\n`);
console.error(`wrote evidence/mainnet-p1.json; requests per host: ${JSON.stringify(out.hosts)}`);
