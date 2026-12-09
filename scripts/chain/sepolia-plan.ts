// Pure planning for the Base Sepolia demo deployment (P4, ADR 0005). No I/O: the runner (deploy-sepolia.ts) feeds it
// config, mainnet mirror values and the clock, then sends each step with the ERC-8021 builder-code suffix.
import { Attribution } from "ox/erc8021";

export type Hex = `0x${string}`;
export type Role = "deployer" | "cermin";
export type ContractName = "MockB20" | "MockFeed" | "ShareFeed" | "ShareTwap";

/** Value of one mainnet token copied to Sepolia (read live from Base mainnet at deploy time). */
export interface MirrorValue {
  symbol: string;
  uiMultiplier: bigint;
  feed: { decimals: number; description: string; answer: bigint; updatedAt: bigint };
}

export interface DemoConfig {
  maxStalenessSeconds: number;
  guardWindowSeconds: number;
  twapCapacity: number;
  mirrorTokens: string[];
  replay: { symbol: string; feedOf: string; fromMultiplier: string; toMultiplier: string; leadSeconds: number };
  checkpoints: { symbol: string; count: number };
}

/** An argument is a literal or a reference to the address a previous step created. */
export type Arg = bigint | number | string | { ref: string };

export type Step =
  | { id: string; from: Role; kind: "create"; contract: ContractName; args: Arg[] }
  | { id: string; from: Role; kind: "call"; contract: ContractName; target: string; fn: string; args: Arg[] };

export const ref = (id: string): { ref: string } => ({ ref: id });

/** ERC-8021 schema-0 data suffix for the given builder codes. */
export function builderSuffix(codes: readonly string[]): Hex {
  if (codes.length === 0) throw new Error("builderSuffix: no builder code");
  return Attribution.toDataSuffix({ codes: [...codes] }) as Hex;
}

/** True when transaction input `data` ends with `suffix`. */
export function endsWithSuffix(data: string, suffix: Hex): boolean {
  return data.toLowerCase().endsWith(suffix.slice(2).toLowerCase());
}

/** Calldata or initcode followed by the suffix (constructors decode only the bytes they need; ADR 0005). */
export function withSuffix(data: Hex, suffix: Hex): Hex {
  return `${data}${suffix.slice(2)}` as Hex;
}

function tokenSteps(sym: string, multiplier: bigint, feedId: string, cfg: DemoConfig, mirror: string): Step[] {
  return [
    { id: `${sym}.token`, from: "deployer", kind: "create", contract: "MockB20", args: [mirror, sym, multiplier] },
    {
      id: `${sym}.shareFeed`,
      from: "deployer",
      kind: "create",
      contract: "ShareFeed",
      args: [ref(feedId), ref(`${sym}.token`), cfg.maxStalenessSeconds, cfg.guardWindowSeconds, sym],
    },
    { id: `${sym}.twap`, from: "deployer", kind: "create", contract: "ShareTwap", args: [ref(`${sym}.shareFeed`), cfg.twapCapacity] },
  ];
}

/**
 * Ordered deployment: per mirrored token a MockFeed, MockB20, ShareFeed and ShareTwap; then the replay token on the
 * feed it replays; then the mirror wallet copies each feed answer, schedules the replay change at now + leadSeconds
 * and records the checkpoints. `mirror` is the mirror wallet address (the only account the mocks accept).
 */
export function planDeployment(cfg: DemoConfig, values: readonly MirrorValue[], mirror: string, now: bigint): Step[] {
  const bySym = new Map(values.map((v) => [v.symbol, v]));
  const steps: Step[] = [];
  for (const sym of cfg.mirrorTokens) {
    const v = bySym.get(sym);
    if (!v) throw new Error(`planDeployment: no mainnet value for ${sym}`);
    steps.push({ id: `${sym}.feed`, from: "deployer", kind: "create", contract: "MockFeed", args: [mirror, v.feed.decimals, v.feed.description] });
    steps.push(...tokenSteps(sym, v.uiMultiplier, `${sym}.feed`, cfg, mirror));
  }
  const r = cfg.replay;
  if (!cfg.mirrorTokens.includes(r.feedOf)) throw new Error(`planDeployment: replay feed ${r.feedOf} is not mirrored`);
  steps.push(...tokenSteps(r.symbol, BigInt(r.fromMultiplier), `${r.feedOf}.feed`, cfg, mirror));

  for (const sym of cfg.mirrorTokens) {
    const v = bySym.get(sym)!;
    if (v.feed.answer <= 0n) throw new Error(`planDeployment: ${sym} mainnet answer is not positive`);
    if (v.feed.updatedAt > now) throw new Error(`planDeployment: ${sym} mainnet updatedAt is in the future`);
    steps.push({ id: `${sym}.feed.set`, from: "cermin", kind: "call", contract: "MockFeed", target: `${sym}.feed`, fn: "set", args: [v.feed.answer, v.feed.updatedAt] });
  }
  const at = now + BigInt(r.leadSeconds);
  steps.push({ id: `${r.symbol}.token.setScheduled`, from: "cermin", kind: "call", contract: "MockB20", target: `${r.symbol}.token`, fn: "setScheduled", args: [BigInt(r.toMultiplier), at] });
  for (let i = 1; i <= cfg.checkpoints.count; i++) {
    const c = cfg.checkpoints.symbol;
    steps.push({ id: `${c}.twap.checkpoint.${i}`, from: "cermin", kind: "call", contract: "ShareTwap", target: `${c}.twap`, fn: "checkpoint", args: [] });
  }
  return steps;
}

/** Replace `{ref}` arguments with the addresses created so far; throws when a reference is not deployed yet. */
export function resolveArgs(args: readonly Arg[], addresses: Readonly<Record<string, string>>): (bigint | number | string)[] {
  return args.map((a) => {
    if (typeof a === "object" && a !== null && "ref" in a) {
      const addr = addresses[a.ref];
      if (!addr) throw new Error(`resolveArgs: ${a.ref} is not deployed yet`);
      return addr;
    }
    return a;
  });
}

/** Share price the deployed ShareFeed must serve: answer * 1e18 / multiplier, rounded down (ADR 0003). */
export function expectedSharePrice(answer: bigint, multiplier: bigint): bigint {
  if (multiplier === 0n) throw new Error("expectedSharePrice: zero multiplier");
  return (answer * 10n ** 18n) / multiplier;
}
