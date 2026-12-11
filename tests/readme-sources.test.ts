// P10a: README claims must come from recorded sources, not typing.
// - every x.com / youtu(.be|be.com) URL in README.md and README.ms.md is in evidence/build-in-public.json
//   (a copy of the manual lane's posting log, made by scripts/hantar/copy-bip-urls.py);
// - the Traction paragraph quotes the outside-caller count and block of evidence/traction-base-sepolia.json;
// - both READMEs quote the same vitest and forge counts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const bip = JSON.parse(read("evidence/build-in-public.json"));
const traction = JSON.parse(read("evidence/traction-base-sepolia.json"));
const readmes = { "README.md": read("README.md"), "README.ms.md": read("README.ms.md") };

const SOCIAL = /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|youtu\.be|youtube\.com)\/[^\s)"'<>]+/g;

export function unsourcedUrls(text: string, record: typeof bip): string[] {
  const known = new Set<string>([
    ...record.buildInPublic.map((p: { url: string }) => p.url),
    ...(record.submissionPost ? [record.submissionPost.url] : []),
    ...record.youtube.map((y: { url: string }) => y.url),
  ]);
  return [...text.matchAll(SOCIAL)].map((m) => m[0]).filter((u) => !known.has(u));
}

// P9d: once the manual lane records a YouTube upload, the ▶︎ header link (first 25 lines) plays it, not a repo-relative mp4.
export function headerVideoHref(text: string): string | undefined {
  const head = text.split("\n").slice(0, 25).join("\n");
  return head.match(/<a href="([^"]+)">▶︎ video/)?.[1];
}

const testCounts = (t: string) => ({
  vitest: t.match(/vitest[^\d]{0,20}(\d+)/i)?.[1],
  forge: t.match(/forge[^\d]{0,20}(\d+)\s+(?:tests|ujian)/i)?.[1],
});

describe("README sources", () => {
  it("the posting-log copy has the expected shape", () => {
    expect(Array.isArray(bip.buildInPublic)).toBe(true);
    for (const p of bip.buildInPublic) expect(p.url).toMatch(/^https:\/\/x\.com\/[^/]+\/status\/\d+$/);
    for (const y of bip.youtube) expect(y.url).toMatch(/^https:\/\/(youtu\.be|www\.youtube\.com)\//);
  });

  for (const [name, text] of Object.entries(readmes)) {
    it(`${name}: every X / YouTube URL is in the posting-log copy`, () => {
      expect(unsourcedUrls(text, bip)).toEqual([]);
    });
    it(`${name}: every recorded Build-in-public post is listed`, () => {
      for (const p of bip.buildInPublic) expect(text).toContain(p.url);
    });
    it(`${name}: the ▶︎ header link is the recorded YouTube upload`, () => {
      if (bip.youtube.length === 0) return;
      expect(headerVideoHref(text)).toBe(bip.youtube[bip.youtube.length - 1].url);
    });
    it(`${name}: Traction quotes the recorded outside-caller count and block`, () => {
      const block = Number(traction.block).toLocaleString("en-US");
      const para = text.split("**Traction, 50 %")[1]?.split("\n\n")[0] ?? "";
      expect(para).toContain(block);
      expect(para).toContain(`**${traction.outsideCallers}**`);
    });
  }

  it("sabotage: a URL that is not in the copy is caught", () => {
    expect(unsourcedUrls("see https://x.com/someone/status/1", bip)).toEqual(["https://x.com/someone/status/1"]);
  });

  it("sabotage: a repo-relative mp4 in the header is not the YouTube upload", () => {
    const fake = '<a href="evidence/video/sharefeed-demo.mp4">▶︎ video, 84 s</a>';
    expect(headerVideoHref(fake)).toBe("evidence/video/sharefeed-demo.mp4");
    expect(headerVideoHref(fake)).not.toBe(bip.youtube.at(-1)?.url);
  });

  it("both READMEs quote the same test counts", () => {
    const en = testCounts(readmes["README.md"].split("## Tests and evidence")[1] ?? "");
    const ms = testCounts(readmes["README.ms.md"].split("## Ujian dan bukti")[1] ?? "");
    expect(en.vitest).toBeDefined();
    expect(en.forge).toBeDefined();
    expect(ms).toEqual(en);
  });

  it("the traction record leaves the project wallets out", () => {
    const project = JSON.parse(read("config/sharefeed.json")).sepoliaDemo.projectWallets.map((w: { address: string }) => w.address.toLowerCase());
    for (const a of traction.outsideCallerAddresses) expect(project).not.toContain(a.toLowerCase());
    expect(traction.outsideCallers).toBe(traction.outsideCallerAddresses.length);
  });
});
