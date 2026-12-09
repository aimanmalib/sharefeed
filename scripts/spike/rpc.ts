// Polite JSON-RPC client for public Base hosts (read-only).
// Rules (config/sharefeed.json rpc): at most one request every minIntervalMs per host; HTTP 429 = bounded wait
// (max429Retries, growing backoff) then stop for that host; HTTP 403 = stop for that host at once. No proxies.

export class HostStopped extends Error {
  readonly host: string;
  constructor(host: string, reason: string) {
    super(`rpc host stopped: ${host} (${reason})`);
    this.host = host;
  }
}

export interface RpcOptions {
  minIntervalMs: number;
  max429Retries: number;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export type RpcCall = (url: string, method: string, params: unknown[]) => Promise<unknown>;

export function createRpc(opts: RpcOptions): RpcCall & { requests: Map<string, number> } {
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const last = new Map<string, number>();
  const stopped = new Map<string, string>();
  const requests = new Map<string, number>();
  let id = 0;

  const call = async (url: string, method: string, params: unknown[]): Promise<unknown> => {
    const host = new URL(url).host;
    for (let attempt = 0; ; attempt++) {
      const why = stopped.get(host);
      if (why) throw new HostStopped(host, why);
      const wait = (last.get(host) ?? -Infinity) + opts.minIntervalMs - now();
      if (wait > 0) await sleep(wait);
      last.set(host, now());
      requests.set(host, (requests.get(host) ?? 0) + 1);
      const res = await fetchFn(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
      });
      if (res.status === 403) {
        stopped.set(host, "HTTP 403");
        continue;
      }
      if (res.status === 429) {
        if (attempt >= opts.max429Retries) {
          stopped.set(host, `HTTP 429 after ${attempt} waits`);
          continue;
        }
        await sleep(opts.minIntervalMs * 5 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`rpc ${host} ${method}: HTTP ${res.status}`);
      const body = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (body.error) throw new Error(`rpc ${host} ${method}: ${body.error.message ?? "error"}`);
      return body.result;
    }
  };
  return Object.assign(call, { requests });
}

/** Smallest block in [lo, hi] for which `pred` holds, assuming pred is false then true (monotone). */
export async function firstBlockWhere(lo: number, hi: number, pred: (block: number) => Promise<boolean>): Promise<number> {
  if (!(await pred(hi))) throw new Error(`predicate false at upper bound ${hi}`);
  if (await pred(lo)) throw new Error(`predicate already true at lower bound ${lo}`);
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (await pred(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

export const hex = (n: number | bigint): string => `0x${n.toString(16)}`;

/** Decode the i-th 32-byte word of ABI return data as an unsigned integer. */
export function word(data: string, i: number): bigint {
  const h = data.startsWith("0x") ? data.slice(2) : data;
  const w = h.slice(i * 64, (i + 1) * 64);
  if (w.length !== 64) throw new Error(`return data too short for word ${i}`);
  return BigInt(`0x${w}`);
}

/** Two's-complement int256 from a word. */
export function signedWord(data: string, i: number): bigint {
  const u = word(data, i);
  return u >= 1n << 255n ? u - (1n << 256n) : u;
}

/** Decode an ABI-encoded single `string` return value. */
export function abiString(data: string): string {
  const off = Number(word(data, 0)) / 32;
  const len = Number(word(data, off));
  const h = data.slice(2 + (off + 1) * 64, 2 + (off + 1) * 64 + len * 2);
  return Buffer.from(h, "hex").toString("utf8");
}

/**
 * Last block whose timestamp is <= `target`, searching [lo, hi] (ts(lo) <= target required).
 * Alternates an interpolation guess with a plain halving step, so it stays O(log n) even when the
 * block time changes inside the range (Base went from 2 s blocks to sub-second blocks).
 */
export async function lastBlockAtOrBefore(
  target: number,
  lo: number,
  hi: number,
  ts: (block: number) => Promise<number>,
): Promise<number> {
  let tLo = await ts(lo);
  let tHi = await ts(hi);
  if (tLo > target) throw new Error(`target ${target} is before block ${lo}`);
  if (tHi <= target) return hi;
  for (let step = 0; hi - lo > 1; step++) {
    let mid = Math.floor((lo + hi) / 2);
    if (step % 2 === 0 && tHi > tLo) {
      const guess = lo + Math.floor(((target - tLo) * (hi - lo)) / (tHi - tLo));
      mid = Math.min(hi - 1, Math.max(lo + 1, guess));
    }
    const tMid = await ts(mid);
    if (tMid <= target) [lo, tLo] = [mid, tMid];
    else [hi, tHi] = [mid, tMid];
  }
  return lo;
}
