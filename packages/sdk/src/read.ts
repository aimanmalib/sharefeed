// On-chain reads with viem. Each helper is ONE multicall (one RPC request), so callers stay within public RPC limits.

import { BaseError, ContractFunctionRevertedError, type Address, type PublicClient } from "viem";
import { MULTICALL3, erc8056Abi, shareFeedAbi } from "./abi.ts";
import type { MultiplierState, PendingAction } from "./pending.ts";
import { sharePrice, tokenPrice, type SharePrice, type TokenPrice } from "./units.ts";

export type ReadClient = Pick<PublicClient, "multicall">;

export interface ReadOptions {
  /** Multicall3 address; defaults to the client's chain entry, then the canonical deployment. */
  multicallAddress?: Address;
  blockNumber?: bigint;
}

type ChainLike = { chain?: { contracts?: { multicall3?: { address?: Address } } } };

function mcOpts(client: ReadClient, opts: ReadOptions) {
  const fromChain = (client as ChainLike).chain?.contracts?.multicall3?.address;
  return {
    multicallAddress: opts.multicallAddress ?? fromChain ?? MULTICALL3,
    ...(opts.blockNumber === undefined ? {} : { blockNumber: opts.blockNumber }),
  };
}

export interface TokenState extends MultiplierState {
  address: Address;
}

/** uiMultiplier, newUIMultiplier and effectiveAt of an ERC-8056 token, in one request. */
export async function readToken(client: ReadClient, address: Address, opts: ReadOptions = {}): Promise<TokenState> {
  const [uiMultiplier, newUIMultiplier, effectiveAt] = await client.multicall({
    contracts: [
      { address, abi: erc8056Abi, functionName: "uiMultiplier" },
      { address, abi: erc8056Abi, functionName: "newUIMultiplier" },
      { address, abi: erc8056Abi, functionName: "effectiveAt" },
    ],
    allowFailure: false,
    ...mcOpts(client, opts),
  });
  return { address, uiMultiplier, newUIMultiplier, effectiveAt };
}

/** A price read either succeeds or carries the contract's named revert (e.g. StalePrice). */
export type PriceRead<T> = { ok: true; value: T; updatedAt: bigint } | { ok: false; error: string };

export interface ShareFeedState {
  address: Address;
  description: string;
  decimals: number;
  token: Address;
  source: Address;
  maxStaleness: bigint;
  guardWindow: bigint;
  sharePrice: PriceRead<SharePrice> & { roundId?: bigint };
  tokenPrice: PriceRead<TokenPrice>;
  pending: PendingAction;
}

/** Name of a contract revert inside a viem error, or the short message. */
export function revertName(err: unknown): string {
  if (err instanceof BaseError) {
    const r = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (r instanceof ContractFunctionRevertedError && r.data?.errorName) return r.data.errorName;
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}

/** Everything the demo shows for one ShareFeed, in one request. Price reads may fail by name; the rest may not. */
export async function readShareFeed(client: ReadClient, address: Address, opts: ReadOptions = {}): Promise<ShareFeedState> {
  const r = await client.multicall({
    contracts: [
      { address, abi: shareFeedAbi, functionName: "description" },
      { address, abi: shareFeedAbi, functionName: "decimals" },
      { address, abi: shareFeedAbi, functionName: "token" },
      { address, abi: shareFeedAbi, functionName: "source" },
      { address, abi: shareFeedAbi, functionName: "maxStaleness" },
      { address, abi: shareFeedAbi, functionName: "guardWindow" },
      { address, abi: shareFeedAbi, functionName: "pendingAction" },
      { address, abi: shareFeedAbi, functionName: "latestRoundData" },
      { address, abi: shareFeedAbi, functionName: "tokenPrice" },
    ],
    allowFailure: true,
    ...mcOpts(client, opts),
  });
  const must = <T>(x: { status: "success"; result: T } | { status: "failure"; error: Error }, what: string): T => {
    if (x.status === "failure") throw new Error(`readShareFeed ${address}: ${what} failed: ${revertName(x.error)}`);
    return x.result;
  };
  const [pending, current, next, effectiveAt, secondsUntil] = must(r[6] as never, "pendingAction") as readonly [
    boolean, bigint, bigint, bigint, bigint,
  ];
  const lr = r[7] as { status: "success"; result: readonly [bigint, bigint, bigint, bigint, bigint] } | { status: "failure"; error: Error };
  const tp = r[8] as { status: "success"; result: readonly [bigint, bigint] } | { status: "failure"; error: Error };
  return {
    address,
    description: must(r[0] as never, "description"),
    decimals: must(r[1] as never, "decimals"),
    token: must(r[2] as never, "token"),
    source: must(r[3] as never, "source"),
    maxStaleness: must(r[4] as never, "maxStaleness"),
    guardWindow: must(r[5] as never, "guardWindow"),
    pending: { pending, current, next, effectiveAt, secondsUntil },
    sharePrice:
      lr.status === "success"
        ? { ok: true, value: sharePrice(lr.result[1]), updatedAt: lr.result[3], roundId: lr.result[0] }
        : { ok: false, error: revertName(lr.error) },
    tokenPrice:
      tp.status === "success"
        ? { ok: true, value: tokenPrice(tp.result[0]), updatedAt: tp.result[1] }
        : { ok: false, error: revertName(tp.error) },
  };
}
