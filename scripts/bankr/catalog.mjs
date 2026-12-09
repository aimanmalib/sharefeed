// Builds the Bankr catalog folder (SKILL.md, catalog.json, logo.svg) and the README table row from config/bankr-catalog.json.
// Usage: node scripts/bankr/catalog.mjs [--check]   (--check exits 1 when the committed files differ from a fresh build)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => readFileSync(join(root, p), "utf8");

export function loadConfig() {
  return JSON.parse(read("config/bankr-catalog.json"));
}

/** File path (repo-relative) → content, for every file the catalog entry needs. */
export function build(cfg = loadConfig()) {
  const tree = `https://github.com/BankrBot/skills/tree/main/${cfg.slug}`;
  const catalog = {
    schemaVersion: 1,
    slug: cfg.slug,
    provider: cfg.provider,
    providerUrl: cfg.providerUrl,
    logo: "logo.svg",
    demo: cfg.demo,
    setup: cfg.setup,
    install: { type: "bankr", repoPath: cfg.slug, command: `install the ${cfg.slug} skill from ${tree}` },
  };
  const row = `| [${cfg.provider}](${cfg.providerUrl}) | [${cfg.slug}](${cfg.slug}/) | ${cfg.readmeDescription} |\n`;
  const dir = `${cfg.outDir}/${cfg.slug}`;
  return {
    [`${dir}/SKILL.md`]: read(cfg.skillSource),
    [`${dir}/catalog.json`]: JSON.stringify(catalog, null, 2) + "\n",
    [`${dir}/logo.svg`]: read(cfg.logoSource),
    [`${cfg.outDir}/README-row.md`]: row,
  };
}

/** Inserts the row as the last line of the "Available Skills" table; unchanged when a row for the slug exists. */
export function addReadmeRow(readme, row, slug) {
  const lines = readme.split("\n");
  if (lines.some((l) => l.startsWith("| ") && l.includes(`](${slug}/)`))) return readme;
  const head = lines.findIndex((l) => /^## Available Skills/.test(l));
  if (head < 0) throw new Error("README has no '## Available Skills' heading");
  let i = lines.findIndex((l, n) => n > head && l.startsWith("| "));
  if (i < 0) throw new Error("README has no skills table");
  while (i + 1 < lines.length && lines[i + 1].startsWith("| ")) i++;
  lines.splice(i + 1, 0, row.trimEnd());
  return lines.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = build();
  const check = process.argv.includes("--check");
  let drift = 0;
  for (const [p, body] of Object.entries(files)) {
    const abs = join(root, p);
    let now = null;
    try { now = readFileSync(abs, "utf8"); } catch { /* missing */ }
    if (now === body) continue;
    if (check) { console.error(`out of date: ${p}`); drift++; continue; }
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
    console.log(`wrote ${p}`);
  }
  if (drift) process.exit(1);
}
