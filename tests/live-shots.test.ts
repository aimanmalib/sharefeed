// README screenshots are captures of the LIVE site and still match its UI source (P10f, ADR 0019, PL-36):
// every evidence/shots image the README heads show is listed in evidence/shots/live-shots.json with the right sha256,
// and the manifest's UI source hash equals the hash of the current UI files. Change the page without running
// scripts/site/live-shots.mjs again and this goes red.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without type declarations
import { uiSourceHash } from "../scripts/site/ui-hash.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url));
const manifest = JSON.parse(read("evidence/shots/live-shots.json").toString("utf8"));
const cfg = JSON.parse(read("config/sharefeed.json").toString("utf8"));

/** Images under evidence/shots/ in the first 25 lines (the README head). */
function headShots(readme: string): string[] {
  const head = read(readme).toString("utf8").split("\n").slice(0, 25).join("\n");
  return [...head.matchAll(/src="evidence\/shots\/([^"]+)"/g)].map((m) => m[1]!);
}

describe("live screenshots", () => {
  it("manifest covers every configured language and theme of the live site", () => {
    expect(manifest.url).toBe(cfg.web.site.url);
    const got = Object.values(manifest.files as Record<string, { lang: string; theme: string }>).map((f) => `${f.lang}/${f.theme}`);
    for (const lang of cfg.web.site.liveShots.langs) for (const theme of cfg.web.site.liveShots.themes) expect(got).toContain(`${lang}/${theme}`);
  });

  it("each image file is the one the capture wrote", () => {
    for (const [name, f] of Object.entries(manifest.files as Record<string, { sha256: string }>)) {
      expect(createHash("sha256").update(read(`evidence/shots/${name}`)).digest("hex"), name).toBe(f.sha256);
    }
  });

  it("was captured from the current UI source", () => {
    expect(uiSourceHash(root)).toBe(manifest.uiSourceHash);
  });

  for (const readme of ["README.md", "README.ms.md"]) {
    it(`${readme} head shows a light and a dark live capture`, () => {
      const shots = headShots(readme);
      expect(shots.length).toBeGreaterThanOrEqual(2);
      for (const s of shots) expect(Object.keys(manifest.files), s).toContain(s);
      const themes = shots.map((s) => manifest.files[s].theme);
      expect(themes).toEqual(expect.arrayContaining(["light", "dark"]));
    });
  }
});
