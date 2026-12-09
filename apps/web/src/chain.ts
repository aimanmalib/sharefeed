// Live reads (read-only): Base mainnet token + feed, Base Sepolia ShareFeed demo, Blockscout caller count.
// The only write is checkpoint() from the VISITOR's own wallet, on Base Sepolia, when they press the button.
import { readShareFeed, readToken, shareFeedAbi, type ShareFeedState } from "@sharefeed/sdk";
import { createPublicClient, custom, encodeFunctionData, getAddress, type PublicClient } from "viem";
import { base, baseSepolia } from "viem/chains";
import { cfg, deployment, recordedSnapshot, type Address, type TokenSnapshot } from "./data.ts";
import { limitedRpc } from "./rpc.ts";

// ShareFeed is AggregatorV3-shaped, so its ABI also reads a Chainlink feed's latestRoundData.
const checkpointAbi = [{ type: "function", name: "checkpoint", stateMutability: "nonpayable", inputs: [], outputs: [] }] as const;

const rules = (n: { primary: string; fallbacks: string[] }) => ({
  urls: [n.primary, ...n.fallbacks],
  minIntervalMs: cfg.rpc.minIntervalMs,
  max429Retries: cfg.rpc.max429Retries,
});

let mainnet: PublicClient | undefined;
let sepolia: PublicClient | undefined;
const mainnetClient = () =>
  (mainnet ??= createPublicClient({ chain: base, transport: custom({ request: limitedRpc(rules(cfg.rpc.baseMainnet)) }, { retryCount: 0 }) }) as PublicClient);
const sepoliaClient = () =>
  (sepolia ??= createPublicClient({ chain: baseSepolia, transport: custom({ request: limitedRpc(rules(cfg.rpc.baseSepolia)) }, { retryCount: 0 }) }) as PublicClient);

/** Live snapshot of a configured token: multiplier state + feed round + head block. */
export async function readLive(symbol: string): Promise<TokenSnapshot> {
  const rec = recordedSnapshot(symbol);
  const client = mainnetClient();
  const block = await client.getBlock({ blockTag: "latest" });
  const state = await readToken(client, rec.address, { blockNumber: block.number });
  let feed: { answer: bigint; updatedAt: number } | undefined;
  if (rec.feed) {
    const r = await client.readContract({ address: rec.feed, abi: shareFeedAbi, functionName: "latestRoundData", blockNumber: block.number });
    feed = { answer: r[1], updatedAt: Number(r[3]) };
  }
  const { answer: _a, updatedAt: _u, lastChange, ...rest } = rec;
  return {
    ...rest,
    ...(feed ?? {}),
    uiMultiplier: state.uiMultiplier,
    newUIMultiplier: state.newUIMultiplier,
    effectiveAt: Number(state.effectiveAt),
    // the recorded last change still describes the token while the multiplier is the one it changed to
    ...(lastChange && lastChange.to === state.uiMultiplier ? { lastChange } : {}),
    block: Number(block.number),
    at: Number(block.timestamp),
    live: true,
  };
}

export interface SepoliaFeed {
  name: string;
  shareFeed: Address;
  twap: Address;
  state?: ShareFeedState;
  error?: string;
}

export async function readSepoliaFeeds(names: string[]): Promise<SepoliaFeed[]> {
  const client = sepoliaClient();
  const contracts = deployment.contracts as Record<string, { shareFeed: string; twap: string }>;
  const out: SepoliaFeed[] = [];
  for (const name of names) {
    const c = contracts[name];
    if (!c) continue;
    const f: SepoliaFeed = { name, shareFeed: c.shareFeed as Address, twap: c.twap as Address };
    try {
      f.state = await readShareFeed(client, f.shareFeed);
    } catch (err) {
      f.error = shortReason(err);
    }
    out.push(f);
  }
  return out;
}

/** Blockscout v2 transaction list item (the fields used here). */
export interface ScoutTx {
  from?: { hash?: string };
  method?: string | null;
  status?: string | null;
  result?: string | null;
}

/** Unique successful checkpoint() callers, project wallets removed. */
export function countCallers(txs: readonly ScoutTx[], projectWallets: readonly string[]): { outside: number; project: number } {
  const project = new Set(projectWallets.map((a) => a.toLowerCase()));
  const callers = new Set<string>();
  for (const tx of txs) {
    const from = tx.from?.hash?.toLowerCase();
    if (!from || tx.method !== "checkpoint" || (tx.status && tx.status !== "ok")) continue;
    callers.add(from);
  }
  let inside = 0;
  for (const c of callers) if (project.has(c)) inside++;
  return { outside: callers.size - inside, project: inside };
}

/** Reads every page (up to countMaxPages) of transactions sent to each TWAP contract from Blockscout. */
export async function checkpointCallers(twaps: readonly Address[], fetchImpl: typeof fetch = fetch): Promise<{ outside: number; project: number }> {
  const all: ScoutTx[] = [];
  for (const addr of twaps) {
    let url = `${cfg.web.blockscoutApi}/addresses/${addr}/transactions?filter=to`;
    for (let page = 0; page < cfg.web.countMaxPages; page++) {
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`Blockscout HTTP ${res.status}`);
      const body = (await res.json()) as { items?: ScoutTx[]; next_page_params?: Record<string, string | number> | null };
      all.push(...(body.items ?? []));
      if (!body.next_page_params) break;
      const q = new URLSearchParams({ filter: "to", ...Object.fromEntries(Object.entries(body.next_page_params).map(([k, v]) => [k, String(v)])) });
      url = `${cfg.web.blockscoutApi}/addresses/${addr}/transactions?${q}`;
    }
  }
  return countCallers(all, cfg.sepoliaDemo.projectWallets.map((w) => w.address));
}

type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

/** Sends checkpoint() from the visitor's own wallet on Base Sepolia. Returns the transaction hash. */
export async function sendCheckpoint(twap: Address): Promise<string> {
  const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum;
  if (!eth) throw new Error("no-wallet");
  const [from] = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  if (!from) throw new Error("no account");
  const chainHex = `0x${cfg.rpc.baseSepolia.chainId.toString(16)}`;
  if ((await eth.request({ method: "eth_chainId" })) !== chainHex) {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainHex }] });
  }
  const data = encodeFunctionData({ abi: checkpointAbi, functionName: "checkpoint" });
  return (await eth.request({ method: "eth_sendTransaction", params: [{ from: getAddress(from), to: twap, data, value: "0x0" }] })) as string;
}

export const hasWallet = (): boolean => Boolean((window as unknown as { ethereum?: unknown }).ethereum);

/** A short, address-free reason for the page (viem messages carry call details on later lines and after ':'). */
export function shortReason(err: unknown): string {
  const m = err instanceof Error ? ((err as { shortMessage?: string }).shortMessage ?? err.message) : String(err);
  const line = m.split("\n")[0]!;
  const tail = line.includes(": ") ? line.slice(line.lastIndexOf(": ") + 2) : line;
  return tail.replace(/0x[0-9a-fA-F]{8,}/g, "0x…").slice(0, 100).replace(/\.$/, "");
}
