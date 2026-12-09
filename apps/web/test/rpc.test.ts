import { describe, expect, it } from "vitest";
import { limitedRpc } from "../src/rpc.ts";

// Fake clock: sleep advances time, so spacing is measured exactly.
function harness(responses: Record<string, (n: number) => { status: number; body?: unknown }>) {
  let clock = 0;
  const calls: { host: string; at: number }[] = [];
  const counts: Record<string, number> = {};
  const fetchImpl = async (url: string) => {
    const host = new URL(url).host;
    counts[host] = (counts[host] ?? 0) + 1;
    calls.push({ host, at: clock });
    const r = responses[host]!(counts[host]!);
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
  };
  const sleep = async (ms: number) => {
    clock += ms;
  };
  return { fetchImpl, sleep, now: () => clock, calls };
}
const rules = { urls: ["https://a.example", "https://b.example"], minIntervalMs: 400, max429Retries: 2 };
const ok = (result: unknown) => ({ status: 200, body: { jsonrpc: "2.0", id: 1, result } });

describe("limitedRpc", () => {
  it("spaces requests to one host by minIntervalMs", async () => {
    const h = harness({ "a.example": () => ok("0x1") });
    const req = limitedRpc(rules, h.fetchImpl, h.sleep, h.now);
    await Promise.all([req({ method: "eth_blockNumber" }), req({ method: "eth_blockNumber" }), req({ method: "eth_blockNumber" })]);
    expect(h.calls.map((c) => c.at)).toEqual([0, 400, 800]);
  });
  it("403 stops the host for good and moves to the next", async () => {
    const h = harness({ "a.example": () => ({ status: 403 }), "b.example": () => ok("0x2") });
    const req = limitedRpc(rules, h.fetchImpl, h.sleep, h.now);
    expect(await req({ method: "eth_chainId" })).toBe("0x2");
    expect(await req({ method: "eth_chainId" })).toBe("0x2");
    expect(h.calls.filter((c) => c.host === "a.example")).toHaveLength(1);
  });
  it("429 waits a bounded number of times, then stops that host", async () => {
    const h = harness({ "a.example": () => ({ status: 429 }), "b.example": () => ok("0x3") });
    const req = limitedRpc(rules, h.fetchImpl, h.sleep, h.now);
    expect(await req({ method: "eth_chainId" })).toBe("0x3");
    expect(h.calls.filter((c) => c.host === "a.example")).toHaveLength(rules.max429Retries + 1);
    await req({ method: "eth_chainId" });
    expect(h.calls.filter((c) => c.host === "a.example")).toHaveLength(rules.max429Retries + 1);
  });
  it("a node error (revert) is returned, not retried on another host", async () => {
    const h = harness({ "a.example": () => ({ status: 200, body: { error: { code: 3, message: "execution reverted" } } }), "b.example": () => ok("0x") });
    const req = limitedRpc(rules, h.fetchImpl, h.sleep, h.now);
    await expect(req({ method: "eth_call" })).rejects.toThrow("execution reverted");
    expect(h.calls.some((c) => c.host === "b.example")).toBe(false);
  });
  it("fails when every host is stopped", async () => {
    const h = harness({ "a.example": () => ({ status: 403 }), "b.example": () => ({ status: 403 }) });
    const req = limitedRpc(rules, h.fetchImpl, h.sleep, h.now);
    await expect(req({ method: "eth_chainId" })).rejects.toThrow("403");
    await expect(req({ method: "eth_chainId" })).rejects.toThrow();
  });
});
