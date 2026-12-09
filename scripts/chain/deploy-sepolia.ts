// P4 runner: deploy the Sharefeed demo to Base Sepolia from the PROJECT test wallets (ADR 0005). Never an owner wallet,
// never mainnet: mainnet is only READ (feed answers + multipliers to mirror). Every transaction carries the ERC-8021
// builder-code suffix and is read back to prove it. Progress is kept in a state file so a rerun resumes.
//
// Run (Node 22 strips types; `cd contracts && forge build` first):
//   node scripts/chain/deploy-sepolia.ts --check          plan + balances, no transaction
//   node scripts/chain/deploy-sepolia.ts                  deploy to Base Sepolia -> deployments/base-sepolia.json
//   node scripts/chain/deploy-sepolia.ts --rpc http://127.0.0.1:8545   local rehearsal -> state/anvil-deployments.json
//   node scripts/chain/deploy-sepolia.ts mirror [--check]  copy the latest mainnet rounds/multipliers onto the deployed
//                                                          mocks (mirror wallet; ADR 0007); writes only state/, never
//                                                          tracked files, so a cron run leaves the tree clean
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { createPublicClient, createWalletClient, custom, defineChain, encodeDeployData, encodeFunctionData, type Abi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { createRpc, HostStopped, type RpcCall } from "../spike/rpc.ts";
import { freshForSeconds, planMirror, type MainnetToken, type SepoliaToken } from "./mirror-plan.ts";
import { builderSuffix, endsWithSuffix, expectedSharePrice, planDeployment, resolveArgs, withSuffix, type ContractName, type DemoConfig, type Hex, type MirrorValue, type Role } from "./sepolia-plan.ts";

const root = new URL("../../", import.meta.url);
const file = (p: string) => new URL(p, root);
const cfg = JSON.parse(readFileSync(file("config/sharefeed.json"), "utf8"));
const tokenList = JSON.parse(readFileSync(file("config/tokens.json"), "utf8"));
const demo = cfg.sepoliaDemo;

const argv = process.argv.slice(2);
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const checkOnly = argv.includes("--check");
const mirrorMode = argv[0] === "mirror";
const rpcUrl = opt("--rpc") ?? cfg.rpc.baseSepolia.primary;
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)/.test(rpcUrl);
const outPath = opt("--out") ?? (isLocal ? "state/anvil-deployments.json" : "deployments/base-sepolia.json");
const statePath = opt("--state") ?? `state/${isLocal ? "anvil" : "sepolia"}-deploy.json`;
const keysDir = (opt("--keys") ?? demo.keysDir).replace(/^~/, homedir());

const rpc = createRpc({ minIntervalMs: isLocal ? 0 : cfg.rpc.minIntervalMs, max429Retries: cfg.rpc.max429Retries });
const mainRpc = createRpc({ minIntervalMs: cfg.rpc.minIntervalMs, max429Retries: cfg.rpc.max429Retries });
const log = (...a: unknown[]) => console.log(...a);
const json = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x), 2) + "\n";

function artifact(name: ContractName): { abi: Abi; bytecode: Hex } {
  const p = file(`contracts/out/${name}.sol/${name}.json`);
  if (!existsSync(p)) throw new Error(`missing ${p.pathname}: run \`cd contracts && forge build\` first`);
  const a = JSON.parse(readFileSync(p, "utf8"));
  return { abi: a.abi, bytecode: a.bytecode.object };
}

/** First answering host among primary + fallbacks; 403/429 stop a host (HostStopped) and the next is tried. */
async function mainnetCall(method: string, params: unknown[]): Promise<unknown> {
  const hosts: string[] = [cfg.rpc.baseMainnet.primary, ...cfg.rpc.baseMainnet.fallbacks];
  for (const h of hosts) {
    try {
      return await mainRpc(h, method, params);
    } catch (e) {
      if (!(e instanceof HostStopped)) throw e;
      log(`mainnet ${e.message}; next host`);
    }
  }
  throw new Error("every Base mainnet host stopped");
}

const mainClient = createPublicClient({ transport: custom({ request: ({ method, params }) => mainnetCall(method, params as unknown[]) }) });

async function readMirrorValues(): Promise<{ values: MirrorValue[]; mainnetBlock: bigint }> {
  const feedAbi = artifact("MockFeed").abi;
  const tokAbi = artifact("MockB20").abi;
  const mainnetBlock = await mainClient.getBlockNumber();
  const values: MirrorValue[] = [];
  for (const sym of demo.mirrorTokens as string[]) {
    const t = tokenList.tokens.find((x: { symbol: string }) => x.symbol === sym);
    if (!t?.feed) throw new Error(`config/tokens.json: ${sym} has no feed to mirror`);
    const read = (address: string, abi: Abi, functionName: string) =>
      mainClient.readContract({ address: address as Hex, abi, functionName, blockNumber: mainnetBlock });
    const decimals = Number(await read(t.feed, feedAbi, "decimals"));
    const description = (await read(t.feed, feedAbi, "description")) as string;
    const round = (await read(t.feed, feedAbi, "latestRoundData")) as readonly bigint[];
    const uiMultiplier = (await read(t.address, tokAbi, "uiMultiplier")) as bigint;
    values.push({ symbol: sym, uiMultiplier, feed: { decimals, description, answer: round[1]!, updatedAt: round[3]! } });
  }
  return { values, mainnetBlock };
}

interface TxRecord { step: string; from: Role; hash: Hex; block: number; gasUsed: string; suffix: true; address?: string; contract?: ContractName; ctorArgs?: Hex }
interface State { chainId: number; startedAt: string; now: string; mainnetBlock: string; mirror: MirrorValue[]; addresses: Record<string, string>; txs: TxRecord[] }

function loadState(chainId: number): State | undefined {
  if (!existsSync(file(statePath))) return undefined;
  const s = JSON.parse(readFileSync(file(statePath), "utf8"));
  if (s.chainId !== chainId) throw new Error(`${statePath} is for chain ${s.chainId}, not ${chainId}`);
  s.mirror = s.mirror.map((v: MirrorValue) => ({ ...v, uiMultiplier: BigInt(v.uiMultiplier), feed: { ...v.feed, answer: BigInt(v.feed.answer), updatedAt: BigInt(v.feed.updatedAt) } }));
  return s;
}
function save(path: string, v: unknown) {
  mkdirSync(dirname(file(path).pathname), { recursive: true });
  writeFileSync(file(path), json(v));
}

type Account = ReturnType<typeof privateKeyToAccount>;
type Pub = ReturnType<typeof createPublicClient>;

/** Sepolia (or local) clients for the project wallets in `roles`; keys must match config projectWallets. */
async function connect(roles: Role[]) {
  const call: RpcCall = rpc;
  const transport = custom({ request: ({ method, params }) => call(rpcUrl, method, (params ?? []) as unknown[]) });
  const pub = createPublicClient({ transport });
  const chainId = await pub.getChainId();
  if (!isLocal && chainId !== cfg.rpc.baseSepolia.chainId) throw new Error(`refusing chain ${chainId}: Base Sepolia only`);
  const chain = defineChain({ id: chainId, name: `chain-${chainId}`, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } });
  const accounts = Object.fromEntries(roles.map((r) => [r, privateKeyToAccount(readFileSync(`${keysDir}/sepolia-${r}`, "utf8").trim() as Hex)])) as Record<Role, Account>;
  for (const w of demo.projectWallets as { role: Role; address: string }[]) {
    if (accounts[w.role] && accounts[w.role].address.toLowerCase() !== w.address.toLowerCase()) throw new Error(`key for ${w.role} does not match config projectWallets`);
  }
  const suffix = builderSuffix([demo.builderCode.code]);
  const wallet = (r: Role) => createWalletClient({ account: accounts[r], chain, transport });
  return { pub, chainId, accounts, suffix, wallet };
}

/** Sends one suffixed transaction, waits for success and proves the suffix is on chain; `onRecord` persists it. */
function makeSend(pub: Pub, wallet: (r: Role) => ReturnType<typeof createWalletClient>, suffix: Hex, onRecord: (rec: TxRecord) => void) {
  return async (step: string, from: Role, req: { to?: Hex; data: Hex; value?: bigint }) => {
    const data = withSuffix(req.data, suffix);
    const hash = await wallet(from).sendTransaction({ to: req.to ?? null, data, value: req.value ?? 0n } as never);
    const r = await pub.waitForTransactionReceipt({ hash, timeout: demo.receiptTimeoutMs, pollingInterval: isLocal ? 200 : 2000 });
    if (r.status !== "success") throw new Error(`${step}: reverted (${hash})`);
    const tx = await pub.getTransaction({ hash });
    if (!endsWithSuffix(tx.input, suffix)) throw new Error(`${step}: builder suffix missing (${hash})`);
    const rec: TxRecord = { step, from, hash, block: Number(r.blockNumber), gasUsed: r.gasUsed.toString(), suffix: true };
    if (r.contractAddress) rec.address = r.contractAddress;
    onRecord(rec);
    log(`ok ${step} ${hash}${rec.address ? ` -> ${rec.address}` : ""}`);
    return rec;
  };
}

async function main() {
  const { pub, chainId, accounts, suffix, wallet } = await connect(["deployer", "cermin"]);

  let state = loadState(chainId);
  if (!state) {
    const { values, mainnetBlock } = await readMirrorValues();
    const head = await pub.getBlock();
    state = { chainId, startedAt: new Date().toISOString(), now: head.timestamp.toString(), mainnetBlock: mainnetBlock.toString(), mirror: values, addresses: {}, txs: [] };
  }
  const dcfg: DemoConfig = { ...demo, maxStalenessSeconds: cfg.feed.maxStalenessSeconds, guardWindowSeconds: cfg.alerts.warningWindowSeconds };
  const steps = planDeployment(dcfg, state.mirror, accounts.cermin.address, BigInt(state.now));
  const done = new Set(state.txs.map((t) => t.step));
  const bal = { deployer: await pub.getBalance({ address: accounts.deployer.address }), cermin: await pub.getBalance({ address: accounts.cermin.address }) };
  log(`chain ${chainId} via ${new URL(rpcUrl).host}; mainnet block ${state.mainnetBlock}; ${steps.length} steps, ${done.size} done`);
  log(`balances wei: deployer ${bal.deployer} (${accounts.deployer.address}), cermin ${bal.cermin} (${accounts.cermin.address})`);
  log(`builder suffix ${suffix}`);
  if (checkOnly) {
    for (const s of steps) log(`${done.has(s.id) ? "done" : "todo"} ${s.id}`);
    return;
  }

  const send = makeSend(pub, wallet, suffix, (rec) => {
    state!.txs.push(rec);
    save(statePath, state);
  });

  // The mirror wallet pays for its own calls: top it up from the deployer once (testnet ETH between project wallets).
  if (!done.has("fund.cermin") && bal.cermin < BigInt(demo.minMirrorBalanceWei)) {
    if (bal.deployer < BigInt(demo.minDeployerBalanceWei)) throw new Error(`deployer balance ${bal.deployer} < ${demo.minDeployerBalanceWei}: fund ${accounts.deployer.address} first`);
    await send("fund.cermin", "deployer", { to: accounts.cermin.address, data: "0x", value: BigInt(demo.minMirrorBalanceWei) * 2n });
  }
  for (const s of steps) {
    if (done.has(s.id)) continue;
    const { abi, bytecode } = artifact(s.contract);
    const args = resolveArgs(s.args, state.addresses);
    if (s.kind === "create") {
      const data = encodeDeployData({ abi, bytecode, args });
      const rec = await send(s.id, s.from, { data });
      // Kept for Sourcify: the creation input ends with the suffix, so verification needs the bare constructor args.
      rec.contract = s.contract;
      rec.ctorArgs = `0x${data.slice(bytecode.length)}` as Hex;
      state.addresses[s.id] = rec.address!;
      save(statePath, state);
    } else {
      await send(s.id, s.from, { to: state.addresses[s.target] as Hex, data: encodeFunctionData({ abi, functionName: s.fn, args }) });
    }
  }
  const { record, txLog } = await summary(pub, state, suffix);
  save(outPath, record);
  save(txLogPath(outPath), txLog);
  log(`wrote ${outPath} + ${txLogPath(outPath)}`);
}

async function summary(pub: ReturnType<typeof createPublicClient>, state: State, suffix: Hex) {
  const sfAbi = artifact("ShareFeed").abi;
  const syms: string[] = [...demo.mirrorTokens, demo.replay.symbol];
  const contracts: Record<string, Record<string, string>> = {};
  const checks: Record<string, unknown> = {};
  for (const sym of syms) {
    const feedId = sym === demo.replay.symbol ? `${demo.replay.feedOf}.feed` : `${sym}.feed`;
    contracts[sym] = { b20: state.addresses[`${sym}.token`]!, feed: state.addresses[feedId]!, shareFeed: state.addresses[`${sym}.shareFeed`]!, twap: state.addresses[`${sym}.twap`]! };
    const sf = contracts[sym]!.shareFeed as Hex;
    const round = (await pub.readContract({ address: sf, abi: sfAbi, functionName: "latestRoundData" })) as readonly bigint[];
    const pending = (await pub.readContract({ address: sf, abi: sfAbi, functionName: "pendingAction" })) as readonly unknown[];
    const src = state.mirror.find((v) => v.symbol === (sym === demo.replay.symbol ? demo.replay.feedOf : sym))!;
    const mult = sym === demo.replay.symbol ? BigInt(demo.replay.fromMultiplier) : src.uiMultiplier;
    const expected = expectedSharePrice(src.feed.answer, mult);
    if (round[1] !== expected) throw new Error(`${sym}: latestRoundData ${round[1]} != expected ${expected}`);
    checks[sym] = { latestRoundDataAnswer: round[1], expected, mirroredTokenAnswer: src.feed.answer, multiplier: mult, pendingAction: pending };
  }
  const record = {
    $comment: "Base Sepolia demo deployment (ADR 0005). Values mirrored from Base mainnet by the project's mirror wallet: project work, never usage.",
    chainId: state.chainId,
    deployedAt: state.startedAt,
    mainnetMirrorBlock: Number(state.mainnetBlock),
    explorer: isLocal ? null : cfg.rpc.baseSepolia.explorer,
    builderCode: demo.builderCode.code,
    contracts,
    checks,
  };
  const txLog = {
    $comment: "Transaction log of the Base Sepolia demo deployment (ADR 0005): hashes, creation ctor args for Sourcify, the builder-code suffix and the project wallets that sent them. Kept apart from base-sepolia.json so that file holds addresses only.",
    chainId: state.chainId,
    builderCode: demo.builderCode.code,
    builderSuffix: suffix,
    projectWallets: demo.projectWallets,
    txs: state.txs,
  };
  return { record, txLog };
}

// The record keeps only contract addresses (no EOAs, no hashes, no calldata) so address scanners never read a hash or calldata as an address;
// hashes and ctor args live next to it in <name>.txs.json.
function txLogPath(p: string) {
  return p.replace(/\.json$/, "") + ".txs.json";
}

/**
 * Mirror refresh (P4b): mainnet feed rounds + multipliers -> the deployed Sepolia mocks, sent by the mirror wallet
 * (project work, never usage). Then every deployed ShareFeed is read; one that still reverts exits 2 for the cron log.
 */
async function mirror() {
  const { pub, chainId, accounts, suffix, wallet } = await connect(["cermin"]);
  const recordPath = opt("--deployments") ?? outPath;
  const record = JSON.parse(readFileSync(file(recordPath), "utf8"));
  if (record.chainId !== chainId) throw new Error(`${recordPath} is for chain ${record.chainId}, not ${chainId}`);
  const feedAbi = artifact("MockFeed").abi;
  const tokAbi = artifact("MockB20").abi;
  const mainnetBlock = await mainClient.getBlockNumber();
  const mainnet: MainnetToken[] = [];
  const sepolia: SepoliaToken[] = [];
  for (const sym of demo.mirrorTokens as string[]) {
    const t = tokenList.tokens.find((x: { symbol: string }) => x.symbol === sym);
    const dep = record.contracts[sym];
    if (!t?.feed || !dep) throw new Error(`${sym}: needs a mainnet feed in config/tokens.json and a Sepolia deployment in ${recordPath}`);
    const m = (address: string, abi: Abi, functionName: string) => mainClient.readContract({ address: address as Hex, abi, functionName, blockNumber: mainnetBlock });
    const sp = (address: string, abi: Abi, functionName: string) => pub.readContract({ address: address as Hex, abi, functionName });
    const mr = (await m(t.feed, feedAbi, "latestRoundData")) as readonly bigint[];
    mainnet.push({ symbol: sym, answer: mr[1]!, updatedAt: mr[3]!, uiMultiplier: (await m(t.address, tokAbi, "uiMultiplier")) as bigint, newUIMultiplier: (await m(t.address, tokAbi, "newUIMultiplier")) as bigint, effectiveAt: (await m(t.address, tokAbi, "effectiveAt")) as bigint });
    const sr = (await sp(dep.feed, feedAbi, "latestRoundData")) as readonly bigint[];
    sepolia.push({ symbol: sym, feed: dep.feed, b20: dep.b20, answer: sr[1]!, updatedAt: sr[3]!, uiMultiplier: (await sp(dep.b20, tokAbi, "uiMultiplier")) as bigint, newUIMultiplier: (await sp(dep.b20, tokAbi, "newUIMultiplier")) as bigint, effectiveAt: (await sp(dep.b20, tokAbi, "effectiveAt")) as bigint });
  }
  const now = (await pub.getBlock()).timestamp;
  const { actions, skipped } = planMirror(mainnet, sepolia, now);
  log(`${new Date().toISOString()} mirror: mainnet block ${mainnetBlock}, Sepolia time ${now}, cermin ${await pub.getBalance({ address: accounts.cermin.address })} wei`);
  for (const k of skipped) log(`skip ${k.symbol}: ${k.reason}`);
  for (const a of actions) log(`${checkOnly ? "todo" : "send"} ${a.symbol} ${a.kind}(${a.args.join(", ")})`);
  if (!checkOnly) {
    const logPath = opt("--mirror-state") ?? `state/${isLocal ? "anvil" : "sepolia"}-mirror.json`;
    const runs = existsSync(file(logPath)) ? JSON.parse(readFileSync(file(logPath), "utf8")) : { chainId, runs: [] };
    const run = { at: new Date().toISOString(), mainnetBlock: mainnetBlock.toString(), txs: [] as TxRecord[] };
    runs.runs.push(run);
    const send = makeSend(pub, wallet, suffix, (rec) => {
      run.txs.push(rec);
      save(logPath, runs);
    });
    for (const a of actions) {
      const abi = a.kind === "feed.set" ? feedAbi : tokAbi;
      await send(`mirror.${a.symbol}.${a.kind}`, "cermin", { to: a.target, data: encodeFunctionData({ abi, functionName: a.fn, args: a.args }) });
    }
    save(logPath, runs);
  }
  const sfAbi = artifact("ShareFeed").abi;
  const head = (await pub.getBlock()).timestamp;
  let bad = 0;
  for (const [sym, c] of Object.entries(record.contracts as Record<string, { shareFeed: Hex }>)) {
    try {
      const r = (await pub.readContract({ address: c.shareFeed, abi: sfAbi, functionName: "latestRoundData" })) as readonly bigint[];
      log(`shareFeed ${sym}: answer ${r[1]}, fresh for ${freshForSeconds(r[3]!, head, cfg.feed.maxStalenessSeconds)} s`);
    } catch (e) {
      bad++;
      log(`shareFeed ${sym}: REVERTS ${e instanceof Error ? e.message.split("\n")[0] : e}`);
    }
  }
  if (bad) process.exit(2);
}

(mirrorMode ? mirror() : main()).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
