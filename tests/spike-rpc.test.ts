import { describe, expect, it } from "vitest";
import { HostStopped, abiString, createRpc, firstBlockWhere, lastBlockAtOrBefore, signedWord, word } from "../scripts/spike/rpc.ts";

// Fake clock + fetch: no network, no real waiting.
function harness(statuses: number[]) {
  let t = 0;
  const sleeps: number[] = [];
  const sentAt: number[] = [];
  const fetchFn = (async () => {
    sentAt.push(t);
    const status = statuses.shift() ?? 200;
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1" }), { status });
  }) as typeof fetch;
  const rpc = createRpc({
    minIntervalMs: 400,
    max429Retries: 2,
    fetchFn,
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
  });
  return { rpc, sleeps, sentAt };
}

const URL_A = "https://a.example/rpc";

describe("spike RPC client", () => {
  it("spaces requests to one host by at least minIntervalMs", async () => {
    const h = harness([]);
    for (let i = 0; i < 3; i++) await h.rpc(URL_A, "eth_blockNumber", []);
    expect(h.sentAt).toEqual([0, 400, 800]);
    expect(h.rpc.requests.get("a.example")).toBe(3);
  });

  it("does not delay a different host", async () => {
    const h = harness([]);
    await h.rpc(URL_A, "eth_blockNumber", []);
    await h.rpc("https://b.example/", "eth_blockNumber", []);
    expect(h.sentAt).toEqual([0, 0]);
  });

  it("waits a bounded number of times on 429, then stops the host for good", async () => {
    const h = harness([429, 429, 429]);
    await expect(h.rpc(URL_A, "eth_call", [])).rejects.toBeInstanceOf(HostStopped);
    expect(h.sentAt.length).toBe(3); // first try + 2 bounded waits
    await expect(h.rpc(URL_A, "eth_call", [])).rejects.toThrow(/429/);
    expect(h.sentAt.length).toBe(3); // no further request to a stopped host
  });

  it("recovers when a 429 clears within the bound", async () => {
    const h = harness([429, 200]);
    await expect(h.rpc(URL_A, "eth_call", [])).resolves.toBe("0x1");
  });

  it("stops a host at once on 403", async () => {
    const h = harness([403]);
    await expect(h.rpc(URL_A, "eth_getLogs", [])).rejects.toThrow(/403/);
    expect(h.sentAt.length).toBe(1);
  });
});

describe("block search", () => {
  it("firstBlockWhere finds the first true block of a monotone predicate", async () => {
    let calls = 0;
    const b = await firstBlockWhere(1000, 2_000_000, async (x) => (calls++, x >= 1_234_567));
    expect(b).toBe(1_234_567);
    expect(calls).toBeLessThan(25);
  });

  it("firstBlockWhere refuses bounds that do not bracket the change", async () => {
    await expect(firstBlockWhere(0, 10, async () => false)).rejects.toThrow(/upper bound/);
    await expect(firstBlockWhere(0, 10, async () => true)).rejects.toThrow(/lower bound/);
  });

  it("lastBlockAtOrBefore handles a block time that changes mid-range (2 s then 0.2 s)", async () => {
    // Blocks 0..999 every 2 s, then every 0.2 s (timestamps floor to whole seconds, so several blocks share one).
    const ts = async (b: number) => (b < 1000 ? 2 * b : 2000 + Math.floor((b - 1000) / 5));
    for (const target of [0, 1, 1999, 2000, 2001, 2500, 4000]) {
      const b = await lastBlockAtOrBefore(target, 0, 20_000, ts);
      expect(await ts(b)).toBeLessThanOrEqual(target);
      expect(await ts(b + 1)).toBeGreaterThan(target);
    }
    await expect(lastBlockAtOrBefore(-1, 0, 10, ts)).rejects.toThrow(/before block/);
  });
});

describe("ABI decoding", () => {
  it("reads words, int256 and strings", () => {
    const neg = "f".repeat(63) + "e"; // -2
    expect(word(`0x${"0".repeat(63)}7`, 0)).toBe(7n);
    expect(signedWord(`0x${neg}`, 0)).toBe(-2n);
    // description() of the SNDK feed as returned on chain.
    const d =
      "0x0000000000000000000000000000000000000000000000000000000000000020" +
      "000000000000000000000000000000000000000000000000000000000000000d" +
      "436f696e6261736520534e444b00000000000000000000000000000000000000";
    expect(abiString(d)).toBe("Coinbase SNDK");
    expect(() => word("0x12", 0)).toThrow(/too short/);
  });
});
