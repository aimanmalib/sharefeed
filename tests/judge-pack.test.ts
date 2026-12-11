// Judge pack guard: the template has text only (every number is a placeholder filled from repo records), the
// committed PDF has two pages, and both READMEs link it in the first 25 lines.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without type declarations
import { countForgeTests, fill, OUT, proofSvg, sndkProof, TEMPLATE, values } from "../scripts/judge-pack.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const template = read(TEMPLATE);
const p1 = JSON.parse(read("evidence/mainnet-p1.json"));
const dep = JSON.parse(read("deployments/base-sepolia.json"));

describe("judge pack", () => {
  it("fills every placeholder from the repo and leaves no brace", () => {
    const html = fill(template, values());
    expect(html).not.toMatch(/\{\{\w+\}\}/);
    for (const c of Object.values(dep.contracts) as { shareFeed: string; twap: string }[]) {
      expect(html).toContain(c.shareFeed);
      expect(html).toContain(c.twap);
    }
  });

  it("a missing value throws instead of printing a bare placeholder", () => {
    expect(() => fill("x {{nope}}", {})).toThrow(/nope/);
  });

  it("types no number into the template", () => {
    const text = template.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ");
    // Allowed digits: names only ("2 minutes", "page 1 of 2", AggregatorV3, ERC-8056, B20, mainnet-p1, iPhone 13).
    const stray = text
      .replace(/Judges in 2 minutes|page \d of 2|AggregatorV3|ERC-8056|B20|erc8056|Ravenium22|mainnet-p1|iPhone 13/g, "")
      .match(/\d/g);
    expect(stray).toBeNull();
  });

  it("the SNDKc proof is read from the recorded rounds", () => {
    const p = sndkProof(p1);
    expect(p.from).toBe(1);
    expect(p.to).toBe(8);
    expect(p.after / p.before).toBeGreaterThan(0.5); // per token: no 8x drop
    expect(p.ifPerShare).toBeCloseTo(p.before / 8, 6);
    expect(proofSvg(p)).toContain(p.after.toFixed(2));
  });

  it("counts Foundry tests from contracts/test", () => {
    expect(countForgeTests()).toBeGreaterThan(0);
  });

  it("the committed PDF has two pages", () => {
    const pdf = readFileSync(new URL(`../${OUT}`, import.meta.url)).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)?.length).toBe(2);
  });

  for (const name of ["README.md", "README.ms.md"]) {
    it(`${name} links the PDF in its first 25 lines`, () => {
      expect(read(name).split("\n").slice(0, 25).join("\n")).toContain(`href="${OUT}"`);
    });
  }
});
