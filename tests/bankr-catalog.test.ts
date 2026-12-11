// Bankr catalog entry (P7b, ADR 0013): the generated folder matches the upstream catalog rules and a fresh build.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM helper without type declarations
import { addReadmeRow, build, loadConfig } from "../scripts/bankr/catalog.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const cfg = loadConfig();
const dir = `${cfg.outDir}/${cfg.slug}`;
const catalog = JSON.parse(read(`${dir}/catalog.json`));

describe("bankr catalog folder", () => {
  it("committed files equal a fresh build", () => {
    for (const [p, body] of Object.entries(build(cfg) as Record<string, string>)) expect(read(p), p).toBe(body);
  });
  it("catalog.json follows schemaVersion 1 and its slug equals the folder name", () => {
    expect(catalog.schemaVersion).toBe(1);
    expect(catalog.slug).toBe(dir.split("/").pop());
    expect(catalog.logo).toBe("logo.svg");
    expect(catalog.providerUrl).toMatch(/^https:\/\//);
    expect(Object.keys(catalog.demo).sort()).toEqual(["code", "language", "title"]);
    expect(catalog.setup.length).toBeGreaterThan(0);
    expect(catalog.install).toEqual({
      type: "bankr",
      repoPath: catalog.slug,
      command: `install the ${catalog.slug} skill from https://github.com/BankrBot/skills/tree/main/${catalog.slug}`,
    });
  });
  it("SKILL.md front matter names the slug and carries a description", () => {
    const fm = read(`${dir}/SKILL.md`).match(/^---\n([\s\S]*?)\n---\n/);
    expect(fm).not.toBeNull();
    expect(fm![1]).toMatch(new RegExp(`^name: ${catalog.slug}$`, "m"));
    expect(fm![1]).toMatch(/^description: .{40,}$/m);
  });
  it("logo is a square SVG", () => {
    const svg = read(`${dir}/logo.svg`);
    const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(vb && vb[1] === vb[2]).toBe(true);
  });
  it("demo and PR text stay read-only and claim no endorsement", () => {
    const text = `${catalog.demo.code}\n${catalog.setup.join("\n")}\n${read(cfg.pr.bodyFile)}`;
    expect(text).not.toMatch(/\b(official|partnered|in partnership)\b/i);
    expect(read(cfg.pr.bodyFile)).toMatch(/not affiliated with or endorsed by Bankr, Coinbase, Base/);
    expect(read(cfg.pr.bodyFile)).not.toMatch(/Co-Authored-By|Generated with/i);
  });
});

describe("README row insertion", () => {
  const readme = "# X\n\n## Available Skills\n\n| Provider | Skill | Description |\n| --- | --- | --- |\n| [A](https://a) | [a](a/) | A |\n\n## Adding a Skill\n";
  const row = read(`${cfg.outDir}/README-row.md`);
  it("appends the row after the last table row", () => {
    const out = addReadmeRow(readme, row, cfg.slug).split("\n");
    expect(out[out.indexOf("| [A](https://a) | [a](a/) | A |") + 1]).toBe(row.trimEnd());
    expect(out[out.indexOf(row.trimEnd()) + 1]).toBe("");
  });
  it("is idempotent", () => {
    const once = addReadmeRow(readme, row, cfg.slug);
    expect(addReadmeRow(once, row, cfg.slug)).toBe(once);
  });
  it("refuses a README without the table heading", () => {
    expect(() => addReadmeRow("# X\n", row, cfg.slug)).toThrow(/Available Skills/);
  });
});

describe("pull request guard", () => {
  it("push waits for a recorded trailer choice", () => {
    expect(typeof cfg.pr.trailer).toBe("string");
    expect(typeof cfg.pr.trailerDecided).toBe("boolean");
    const sh = read("scripts/bankr/pr.sh");
    const guard = sh.indexOf('[ "$DECIDED" = true ] ||');
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(sh.indexOf("git push"));
  });
  it("records the decided choice: no AI-attribution trailer (ADR 0014)", () => {
    expect(cfg.pr.trailerDecided).toBe(true);
    expect(cfg.pr.trailer).toBe("");
    expect(cfg.pr.$comment).toMatch(/ADR 0014/);
  });
  it("needs the house outside-PR check to pass before any push", () => {
    const sh = read("scripts/bankr/pr.sh");
    const chk = sh.indexOf("gilap sumbang --periksa");
    expect(chk).toBeGreaterThan(0);
    expect(chk).toBeLessThan(sh.indexOf("git push"));
    expect(sh).not.toMatch(/accepted: no trailer/);
  });
});
