// P11d (ADR 0022): the SDK ships as a tarball attached to a GitHub release, never to npm.
// - packages/sdk stays private and packs dist/ (built JS + .d.ts) through publishConfig, so `npm i <tarball>` works;
// - the install line on the site and in the READMEs comes from config/sharefeed.json web.sdk.installUrl:
//   empty = no install line anywhere; set = README.md, README.ms.md and packages/sdk/README.md quote `npm i <url>`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { builderLedeKey, installCommand, tsSample } from "../apps/web/src/builders.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const cfg = JSON.parse(read("config/sharefeed.json"));
const pkg = JSON.parse(read("packages/sdk/package.json"));
const url: string = cfg.web.sdk.installUrl;
const docs = ["README.md", "README.ms.md", "packages/sdk/README.md"];

describe("SDK tarball packaging", () => {
  it("stays private and packs the built dist, not the TypeScript source", () => {
    expect(pkg.private).toBe(true);
    expect(pkg.files).toContain("dist");
    expect(pkg.publishConfig.exports["."]).toEqual({ types: "./dist/index.d.ts", import: "./dist/index.js" });
    expect(pkg.scripts.prepack).toMatch(/build/);
    expect(pkg.scripts.build).toMatch(/tsconfig\.build\.json/);
  });

  it("install URL, when set, is a release asset of this repo named after the package version", () => {
    if (!url) return;
    expect(url).toBe(`${cfg.web.repoUrl}/releases/download/v${pkg.version}/sharefeed-sdk-${pkg.version}.tgz`);
  });
});

describe("install line follows config", () => {
  it("site: lede key and TypeScript sample", () => {
    expect(builderLedeKey("")).toBe("build.p");
    expect(tsSample("", "0xabc")).not.toMatch(/npm i/);
    expect(builderLedeKey("https://x/y.tgz")).toBe("build.pInstall");
    expect(tsSample("https://x/y.tgz", "0xabc").split("\n")[0]).toBe("// npm i https://x/y.tgz");
    expect(installCommand("")).toBe("");
  });

  it.each(docs)("%s quotes the configured install line (or none when unset)", (f) => {
    const text = read(f);
    if (url) expect(text).toContain(`npm i ${url}`);
    else expect(text).not.toMatch(/releases\/download\/[^\s]*sharefeed-sdk/);
  });

  it.each(docs)("%s never names a different SDK tarball URL", (f) => {
    const found = [...read(f).matchAll(/https:\/\/\S*sharefeed-sdk-[\w.]+\.tgz/g)].map((m) => m[0]);
    for (const u of found) expect(u).toBe(url);
  });
});
