// readToken / readShareFeed against an in-memory chain: a viem custom transport that answers Multicall3 aggregate3
// with values recorded on Base mainnet (evidence/mainnet-p1.json, SNDKc at head). No network.
import {
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeErrorResult,
  encodeFunctionResult,
  toFunctionSelector,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import { describe, expect, it } from "vitest";
import { MULTICALL3, erc8056Abi, readShareFeed, readToken, revertName, shareFeedAbi } from "../src/index.ts";
import { mainnet } from "./vectors.ts";

const aggregate3Abi = [
  {
    type: "function",
    name: "aggregate3",
    stateMutability: "payable",
    inputs: [
      {
        name: "calls",
        type: "tuple[]",
        components: [
          { name: "target", type: "address" },
          { name: "allowFailure", type: "bool" },
          { name: "callData", type: "bytes" },
        ],
      },
    ],
    outputs: [
      {
        name: "returnData",
        type: "tuple[]",
        components: [
          { name: "success", type: "bool" },
          { name: "returnData", type: "bytes" },
        ],
      },
    ],
  },
] as const;

type Reply = { ok: boolean; data: Hex };
type Chain = Map<string, Map<Hex, Reply>>; // address -> selector -> reply

function answer(abi: Abi, functionName: string, result: unknown): [Hex, Reply] {
  const item = abi.find((x) => x.type === "function" && x.name === functionName)!;
  return [toFunctionSelector(item as never), { ok: true, data: encodeFunctionResult({ abi, functionName, result } as never) }];
}

function client(chain: Chain, seen: { to: string; calls: number }[]) {
  return createPublicClient({
    transport: custom({
      async request({ method, params }) {
        if (method !== "eth_call") throw new Error(`unexpected ${method}`);
        const { to, data } = (params as [{ to: Address; data: Hex }])[0];
        const { args } = decodeFunctionData({ abi: aggregate3Abi, data });
        seen.push({ to: to.toLowerCase(), calls: args[0].length });
        const out = args[0].map((c) => {
          const r = chain.get(c.target.toLowerCase())?.get(c.callData.slice(0, 10) as Hex);
          return r ? { success: r.ok, returnData: r.data } : { success: false, returnData: "0x" as Hex };
        });
        return encodeFunctionResult({ abi: aggregate3Abi, functionName: "aggregate3", result: out });
      },
    }),
  });
}

const sndk = mainnet.tokens.find((t: { symbol: string }) => t.symbol === "SNDKc");
const head = sndk.stateAtHead;
const TOKEN = sndk.token as Address;
const FEED = "0x5af0000000000000000000000000000000000001" as Address; // a ShareFeed in the fake chain

function fakeChain(stale: boolean): Chain {
  const r = sndk.headRound;
  const m = BigInt(head.uiMultiplier);
  const share = (BigInt(r.answer) * 10n ** 18n) / m;
  const feed = new Map<Hex, Reply>([
    answer(shareFeedAbi as Abi, "description", "SNDKc share-equivalent (Sharefeed)"),
    answer(shareFeedAbi as Abi, "decimals", sndk.feed.decimals),
    answer(shareFeedAbi as Abi, "token", TOKEN),
    answer(shareFeedAbi as Abi, "source", sndk.feed.address),
    answer(shareFeedAbi as Abi, "maxStaleness", 259_200n),
    answer(shareFeedAbi as Abi, "guardWindow", 86_400n),
    answer(shareFeedAbi as Abi, "pendingAction", [false, m, m, BigInt(head.effectiveAt), 0n]),
    answer(shareFeedAbi as Abi, "latestRoundData", [BigInt(r.roundId), share, BigInt(r.startedAt), BigInt(r.updatedAt), BigInt(r.answeredInRound)]),
    answer(shareFeedAbi as Abi, "tokenPrice", [BigInt(r.answer), BigInt(r.updatedAt)]),
  ]);
  if (stale) {
    const err: Reply = {
      ok: false,
      data: encodeErrorResult({ abi: shareFeedAbi, errorName: "StalePrice", args: [BigInt(r.updatedAt), BigInt(r.updatedAt) + 300_000n, 259_200n] }),
    };
    for (const fn of ["latestRoundData", "tokenPrice"] as const) feed.set(answer(shareFeedAbi as Abi, fn, fn === "tokenPrice" ? [1n, 1n] : [1n, 1n, 1n, 1n, 1n])[0], err);
  }
  const token = new Map<Hex, Reply>([
    answer(erc8056Abi as Abi, "uiMultiplier", m),
    answer(erc8056Abi as Abi, "newUIMultiplier", BigInt(head.newUIMultiplier)),
    answer(erc8056Abi as Abi, "effectiveAt", BigInt(head.effectiveAt)),
  ]);
  return new Map([
    [TOKEN.toLowerCase(), token],
    [FEED.toLowerCase(), feed],
  ]);
}

describe("readToken", () => {
  it("reads the three ERC-8056 values in ONE request (SNDKc at head)", async () => {
    const seen: { to: string; calls: number }[] = [];
    const s = await readToken(client(fakeChain(false), seen), TOKEN);
    expect(s).toEqual({
      address: TOKEN,
      uiMultiplier: BigInt(head.uiMultiplier),
      newUIMultiplier: BigInt(head.newUIMultiplier),
      effectiveAt: BigInt(head.effectiveAt),
    });
    expect(seen).toEqual([{ to: MULTICALL3.toLowerCase(), calls: 3 }]);
  });

  it("uses a caller-given multicall address", async () => {
    const seen: { to: string; calls: number }[] = [];
    const other = "0x0000000000000000000000000000000000000abc" as Address;
    await readToken(client(fakeChain(false), seen), TOKEN, { multicallAddress: other });
    expect(seen[0]!.to).toBe(other);
  });

  it("fails loudly when the token does not answer", async () => {
    await expect(readToken(client(new Map(), []), TOKEN)).rejects.toThrow();
  });
});

describe("readShareFeed", () => {
  it("returns share price = token price ÷ 8 and no pending change for SNDKc at head", async () => {
    const seen: { to: string; calls: number }[] = [];
    const s = await readShareFeed(client(fakeChain(false), seen), FEED);
    expect(seen).toHaveLength(1);
    expect(s.description).toBe("SNDKc share-equivalent (Sharefeed)");
    expect(s.decimals).toBe(8);
    expect(s.token.toLowerCase()).toBe(TOKEN.toLowerCase());
    expect(s.pending.pending).toBe(false);
    expect(s.tokenPrice.ok && s.sharePrice.ok).toBe(true);
    if (s.tokenPrice.ok && s.sharePrice.ok) {
      expect(s.tokenPrice.value).toBe(BigInt(sndk.headRound.answer));
      expect(s.sharePrice.value * 8n).toBe(s.tokenPrice.value);
      expect(s.sharePrice.roundId).toBe(BigInt(sndk.headRound.roundId));
    }
  });

  it("carries the contract's revert name when the source feed is stale", async () => {
    const s = await readShareFeed(client(fakeChain(true), []), FEED);
    expect(s.sharePrice).toEqual({ ok: false, error: "StalePrice" });
    expect(s.tokenPrice).toEqual({ ok: false, error: "StalePrice" });
    expect(s.pending.current).toBe(BigInt(head.uiMultiplier));
  });

  it("throws when a required field reverts", async () => {
    const chain = fakeChain(false);
    chain.get(FEED.toLowerCase())!.delete(answer(shareFeedAbi as Abi, "description", "")[0]);
    await expect(readShareFeed(client(chain, []), FEED)).rejects.toThrow(/description failed/);
  });
});

describe("revertName", () => {
  it("falls back to the message for non-viem errors", () => {
    expect(revertName(new Error("boom"))).toBe("boom");
    expect(revertName("x")).toBe("x");
  });
});
