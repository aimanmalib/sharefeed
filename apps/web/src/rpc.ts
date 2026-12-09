// JSON-RPC over public hosts with the project's rules (config rpc): at most one request per minIntervalMs per host,
// HTTP 429 = bounded wait then stop using that host, HTTP 403 = stop using that host. Hosts are tried in order.

export interface RpcRules {
  urls: string[];
  minIntervalMs: number;
  max429Retries: number;
}

export class RpcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RpcError";
  }
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Sleep = (ms: number) => Promise<void>;

const realSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function limitedRpc(rules: RpcRules, fetchImpl: Fetch = (u, i) => fetch(u, i), sleep: Sleep = realSleep, now: () => number = Date.now) {
  const nextAt = new Map<string, number>();
  const stopped = new Set<string>();
  const queue = new Map<string, Promise<unknown>>();
  let id = 0;

  async function slot(host: string): Promise<void> {
    const wait = (nextAt.get(host) ?? 0) - now();
    if (wait > 0) await sleep(wait);
    nextAt.set(host, now() + rules.minIntervalMs);
  }

  async function once(url: string, body: string): Promise<unknown> {
    const host = new URL(url).host;
    for (let attempt = 0; ; attempt++) {
      await slot(host);
      const res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json" }, body });
      if (res.status === 403) {
        stopped.add(host);
        throw new RpcError(`${host} 403`);
      }
      if (res.status === 429) {
        if (attempt >= rules.max429Retries) {
          stopped.add(host);
          throw new RpcError(`${host} 429`);
        }
        await sleep(rules.minIntervalMs * 2 ** (attempt + 1));
        continue;
      }
      if (!res.ok) throw new RpcError(`${host} HTTP ${res.status}`);
      const json = (await res.json()) as { result?: unknown; error?: { message?: string; code?: number; data?: unknown } };
      if (json.error) {
        const e = new RpcError(json.error.message ?? "rpc error") as RpcError & { code?: number; data?: unknown };
        e.code = json.error.code;
        e.data = json.error.data;
        throw Object.assign(e, { fromNode: true });
      }
      return json.result;
    }
  }

  /** EIP-1193 style request. A node-level error (revert) is returned as is; transport failures move to the next host. */
  return async function request({ method, params }: { method: string; params?: unknown }): Promise<unknown> {
    const body = JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: params ?? [] });
    let last: unknown = new RpcError("no host available");
    for (const url of rules.urls) {
      const host = new URL(url).host;
      if (stopped.has(host)) continue;
      // serialize per host so the interval holds under concurrent callers
      const prev = queue.get(host) ?? Promise.resolve();
      const run = prev.catch(() => undefined).then(() => once(url, body));
      queue.set(host, run);
      try {
        return await run;
      } catch (err) {
        if ((err as { fromNode?: boolean }).fromNode) throw err;
        last = err;
      }
    }
    throw last;
  };
}
