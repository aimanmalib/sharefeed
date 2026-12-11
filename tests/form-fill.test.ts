// P9b: the submission form text is filled from recorded sources, never typed by hand.
// - no link to the (private) repository while it is private; the repo link only when PUBLIC;
// - contract count from the deployment record, test counts equal to the README, traction from the counter's record.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM helper without type declarations
import { fillForm, linkValues } from "../scripts/hantar/fill-form.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const template = read("docs/hantar/HANTAR.md");
const cfg = JSON.parse(read("config/submission.json"));
const traction = JSON.parse(read("evidence/traction-base-sepolia.json"));
const bip = JSON.parse(read("evidence/build-in-public.json"));
const deployments = JSON.parse(read("deployments/base-sepolia.json"));
const readme = read("README.md");

const OWN_REPO = /github\.com\/aimanmalib\/sharefeed/i;
const field = (text: string, heading: string) => (text.split(`\n## ${heading}\n\n`)[1] ?? "").split("\n\n")[0];
const fill = (visibility: string, b = bip) => fillForm(template, { visibility, cfg, traction, bip: b });

describe("form links follow repository visibility", () => {
  it("the template itself carries no link to the repository", () => {
    expect(template).not.toMatch(OWN_REPO);
  });
  it("PRIVATE: no repository link anywhere; the GitHub field is the public docs site", () => {
    const out = fill("PRIVATE");
    expect(out).not.toMatch(OWN_REPO);
    expect(field(out, "GitHub repo or technical docs")).toBe(cfg.docsUrl);
    expect(field(out, "Project socials")).toBe(cfg.socials.join(" · "));
    expect(out).not.toContain("{repo_or_docs}");
  });
  it("PUBLIC: the GitHub field and socials carry the repository URL", () => {
    const out = fill("PUBLIC");
    expect(field(out, "GitHub repo or technical docs")).toBe(cfg.repoUrl);
    expect(field(out, "Project socials")).toContain(cfg.repoUrl);
  });
  it("an unknown visibility answer is treated as private", () => {
    expect(linkValues("", cfg).repoOrDocs).toBe(cfg.docsUrl);
    expect(linkValues("INTERNAL", cfg).repoOrDocs).toBe(cfg.docsUrl);
  });
});

describe("form numbers come from records", () => {
  const out = fill("PRIVATE");
  const metrics = field(out, "Core metrics and analytics source");
  it("outside checkpoint() callers and block are the counter's record", () => {
    expect(metrics).toContain(`outside the project: ${traction.outsideCallers} (counted at block ${traction.block.toLocaleString("en-US")})`);
  });
  it("the contract count equals the distinct addresses in the deployment record", () => {
    type Group = { b20: string; feed: string; shareFeed: string; twap: string };
    const groups = Object.values(deployments.contracts) as Group[];
    const all = new Set(groups.flatMap((g) => Object.values(g).map((a: string) => a.toLowerCase())));
    const own = new Set(groups.flatMap((g) => [g.shareFeed, g.twap].map((a) => a.toLowerCase())));
    const tokens = new Set(groups.map((g) => g.b20.toLowerCase()));
    const feeds = new Set(groups.map((g) => g.feed.toLowerCase()));
    expect(metrics).toContain(
      `Contracts: ${all.size} on Base Sepolia since 9 Dec (${own.size} Sharefeed contracts: ${groups.length} ShareFeed and ${groups.length} ShareTwap; ${tokens.size + feeds.size} mocks: ${tokens.size} B20 tokens and ${feeds.size} price feeds;`,
    );
  });
  it("test counts equal the README test table", () => {
    const vitest = readme.match(/\| vitest \| (\d+) tests/)?.[1];
    const forge = readme.match(/\| forge \| (\d+) tests/)?.[1];
    expect(vitest).toBeDefined();
    expect(metrics).toContain(`${forge} Solidity tests`);
    expect(metrics).toContain(`${vitest} TypeScript tests`);
    expect((out.split("\n## Project Details\n")[1] ?? "").split("\n## ")[0]).toContain(`${forge} Solidity tests`);
  });
  it("names the quest period and Base Sepolia only", () => {
    expect(metrics).toMatch(/^```\nQuest period: 5 Nov to 12 Dec 2026\./);
    expect(field(out, "Deployment status")).toBe("Base Sepolia Testnet (not judged less favorably)");
  });
});

describe("posts come from the posting records", () => {
  const rec = {
    ...bip,
    buildInPublic: [1, 2, 3, 4].map((d) => ({ url: `https://x.com/a/status/${d}`, sentAt: `2026-12-1${d}T00:00:00Z` })),
    submissionPost: { url: "https://x.com/a/status/9", sentAt: "2026-12-12T08:00:00Z" },
  };
  it("top posts: newest first, at most three, the submission post not among them", () => {
    const out = fill("PRIVATE", rec);
    expect(field(out, "Top 3 Build in Public progress posts")).toBe(
      ["https://x.com/a/status/4", "https://x.com/a/status/3", "https://x.com/a/status/2"].join("\n"),
    );
    expect(field(out, "X submission post URL")).toBe("https://x.com/a/status/9");
  });
  it("with nothing recorded the slots stay for the person filling the form", () => {
    const out = fill("PRIVATE", { ...bip, buildInPublic: [], submissionPost: null });
    expect(field(out, "Top 3 Build in Public progress posts")).toBe("{top_posts}");
    expect(field(out, "X submission post URL")).toBe("{submission_post_url}");
  });
  it("the submission post quotes the measured SNDKc numbers and fits one X post", () => {
    const post = read("docs/hantar/POS-HANTAR.md").trim();
    expect(readme).toContain("the first round after read 709.22");
    expect(post).toContain("709.22");
    expect(post.length).toBeLessThanOrEqual(280);
  });
});
