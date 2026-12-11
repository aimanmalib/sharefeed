// Prints the judge pack: content/judge-pack/judge-pack.html (all the text) filled with recorded values, then
// content/judge-pack.pdf (A4, two pages) through Playwright's Chromium. Every number comes from a file in the repo or
// from git (evidence/, deployments/, config/, contracts/test); nothing is typed by hand.
// Run: node scripts/judge-pack.mjs [--out content/judge-pack.pdf]   (through ~/ops/autopilot/bin/ujian-pelayar.sh on the host)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const json = (p) => JSON.parse(read(p));
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

export const TEMPLATE = "content/judge-pack/judge-pack.html";
export const OUT = "content/judge-pack.pdf";

/** Number of Foundry test functions in contracts/test. */
export function countForgeTests(dir = join(root, "contracts/test")) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".t.sol"))
    .reduce((n, f) => n + (readFileSync(join(dir, f), "utf8").match(/\bfunction test\w*\s*\(/g) ?? []).length, 0);
}

/** Fills every {{name}}; a placeholder without a value throws, so the PDF never prints a bare brace. */
export function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in values)) throw new Error(`judge pack: no value for {{${k}}}`);
    return String(values[k]);
  });
}

const utc = (d) => d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
const day = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const wad = (s) => Number(BigInt(s) / 10n ** 14n) / 1e4;
const price = (answer, decimals) => Number(answer) / 10 ** decimals;

/** SNDKc 1 → 8: the last feed round before the change, the first after, and the value a per-share feed would show. */
export function sndkProof(p1) {
  const t = p1.tokens.find((x) => x.symbol === "SNDKc");
  const dec = t.feed.decimals;
  const before = price(t.rounds.find((r) => /change block - 1/.test(r.note)).answer, dec);
  const after = price(t.rounds.find((r) => r.note === "round +1").answer, dec);
  const from = wad(t.change.uiMultiplierBefore);
  const to = wad(t.change.uiMultiplierAfter);
  return { before, after, ifPerShare: (before * from) / to, from, to, block: t.change.block, at: t.change.timestamp };
}

/** Slope chart drawn from the recorded rounds: measured line solid, the per-share alternative dashed. */
export function proofSvg(p) {
  const W = 420, H = 210, top = 22, bottom = 186, x0 = 78, x1 = 330;
  const y = (v) => bottom - ((bottom - top) * v) / p.before;
  const n = (v) => v.toFixed(2);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="SNDKc feed answer: ${n(p.before)} before the change, ${n(p.after)} after; ${n(p.ifPerShare)} if the feed priced one share">
  <g font-family="Geist Mono, monospace" font-size="11" fill="#5a5853">
    <line x1="${x0}" y1="${bottom}" x2="${x1}" y2="${bottom}" stroke="#e3e1db"/>
    <text x="${x0}" y="${H - 6}" text-anchor="middle">last round before</text>
    <text x="${x1}" y="${H - 6}" text-anchor="middle">first round after</text>
  </g>
  <line x1="${x0}" y1="${y(p.before)}" x2="${x1}" y2="${y(p.ifPerShare)}" stroke="#181818" stroke-width="1.5" stroke-dasharray="4 5"/>
  <line x1="${x0}" y1="${y(p.before)}" x2="${x1}" y2="${y(p.after)}" stroke="#ff2f00" stroke-width="4" stroke-linecap="round"/>
  <circle cx="${x0}" cy="${y(p.before)}" r="5.5" fill="#ff2f00"/>
  <circle cx="${x1}" cy="${y(p.after)}" r="5.5" fill="#ff2f00"/>
  <circle cx="${x1}" cy="${y(p.ifPerShare)}" r="5" fill="#fffcf6" stroke="#181818" stroke-width="1.5"/>
  <g font-family="Figtree, sans-serif" fill="#181818">
    <text x="${x0 - 10}" y="${y(p.before) + 4}" text-anchor="end" font-size="13" font-weight="800">${n(p.before)}</text>
    <text x="${x1 + 10}" y="${y(p.after) + 4}" font-size="13" font-weight="800">${n(p.after)}</text>
    <text x="${x1 + 10}" y="${y(p.after) + 19}" font-size="10" fill="#5a5853">measured</text>
    <text x="${x1 + 10}" y="${y(p.ifPerShare) + 4}" font-size="13" font-weight="800">${n(p.ifPerShare)}</text>
    <text x="${x1 + 10}" y="${y(p.ifPerShare) + 19}" font-size="10" fill="#5a5853">if it priced a share</text>
  </g>
</svg>`;
}

/** Every template value, read from the repo. Pure apart from file reads and git, so tests can call it offline. */
export function values() {
  const p1 = json("evidence/mainnet-p1.json");
  const dep = json("deployments/base-sepolia.json");
  const src = json("evidence/sourcify-base-sepolia.json");
  const traction = json("evidence/traction-base-sepolia.json");
  const sub = json("config/submission.json");
  const site = json("config/bankr-catalog.json").providerUrl;
  const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
  const first = new Date(git("log", "--reverse", "--format=%cI").split("\n")[0]);
  const proof = sndkProof(p1);
  const rows = Object.entries(dep.contracts)
    .map(
      ([sym, c]) =>
        `<tr><td>${esc(sym)}</td><td class="mono"><a href="${dep.explorer}/address/${c.shareFeed}">${c.shareFeed}</a></td>` +
        `<td class="mono"><a href="${dep.explorer}/address/${c.twap}">${c.twap}</a></td></tr>`,
    )
    .join("\n");
  const ours = Object.values(dep.contracts).flatMap((c) => [c.shareFeed, c.twap]);
  const all = new Set(Object.values(dep.contracts).flatMap((c) => [c.b20, c.feed, c.shareFeed, c.twap]));
  const fonts = pathToFileURL(join(root, "apps/web/public/fonts")).href;
  return {
    base: `<base href="${pathToFileURL(join(root, "content/judge-pack")).href}/">`,
    fontFaces: [
      `@font-face{font-family:Figtree;font-weight:300 900;src:url(${fonts}/figtree.woff2)}`,
      `@font-face{font-family:"Geist Mono";font-weight:400;src:url(${fonts}/geist-mono-400.woff2)}`,
      `@font-face{font-family:"Geist Mono";font-weight:500;src:url(${fonts}/geist-mono-500.woff2)}`,
    ].join("\n"),
    logo: pathToFileURL(join(root, "apps/web/public/logo.svg")).href,
    shotLight: pathToFileURL(join(root, "evidence/shots/webkit-iphone13-en-light.jpg")).href,
    shotDark: pathToFileURL(join(root, "evidence/shots/webkit-iphone13-en-dark.jpg")).href,
    site,
    siteHost: new URL(site).host,
    repoUrl: sub.repoUrl,
    repoHost: sub.repoUrl.replace(/^https:\/\//, ""),
    explorer: dep.explorer,
    chainId: dep.chainId,
    changeDay: day(new Date(proof.at * 1000)),
    changeBlock: proof.block.toLocaleString("en-US"),
    fromMult: proof.from,
    toMult: proof.to,
    ratio: (proof.after / proof.before).toFixed(3),
    naiveRatio: (proof.from / proof.to).toFixed(3),
    proofSvg: proofSvg(proof),
    sndkFeed: dep.contracts.SNDKc.shareFeed,
    sndkFeedShort: short(dep.contracts.SNDKc.shareFeed),
    verified: src.contracts.filter((c) => c.runtimeMatch === "exact_match").length,
    forgeTests: countForgeTests(),
    contractRows: rows,
    sharefeedContracts: new Set(ours).size,
    mockContracts: all.size - new Set(ours).size,
    outsideCallers: traction.outsideCallers,
    tractionBlock: Number(traction.block).toLocaleString("en-US"),
    tractionAt: utc(new Date(traction.measuredAt)),
    projectTxs: traction.projectCheckpointTxs,
    firstCommit: day(first),
    printedAt: utc(new Date()),
    commit: git("rev-parse", "--short", "HEAD"),
  };
}

async function main() {
  const html = fill(read(TEMPLATE), values());
  const dir = mkdtempSync(join(tmpdir(), "judge-pack-"));
  try {
    const page = join(dir, "pack.html");
    writeFileSync(page, html);
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch();
    const tab = await browser.newPage();
    await tab.goto(pathToFileURL(page).href, { waitUntil: "load" });
    await tab.evaluate("document.fonts.ready");
    const out = arg("--out") ?? join(root, OUT);
    await tab.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
    if (process.env.JUDGE_PACK_PNG) {
      await tab.setViewportSize({ width: 794, height: 1123 });
      await tab.screenshot({ path: process.env.JUDGE_PACK_PNG, fullPage: true });
    }
    await browser.close();
    console.log(`judge pack: ${out}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
