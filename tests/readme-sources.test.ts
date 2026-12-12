// P10a: README claims must come from recorded sources, not typing.
// - every x.com / youtu(.be|be.com) URL in README.md and README.ms.md is in evidence/build-in-public.json
//   (a copy of the manual lane's posting log, made by scripts/hantar/copy-bip-urls.py);
// - the Traction paragraph quotes the outside-caller count and block of evidence/traction-base-sepolia.json;
// - both READMEs quote the same vitest and forge counts.
// P10e: the counts (badge + table) and run id come from evidence/gate-run.json, and the README head (first 60 lines)
//   points at one video only (PL-40): the YouTube upload, with the repo mp4 named further down.
import { readFileSync } from "node:fs";
// @ts-expect-error plain ESM script without type declarations
import { countForgeTests } from "../scripts/judge-pack.mjs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const bip = JSON.parse(read("evidence/build-in-public.json"));
const traction = JSON.parse(read("evidence/traction-base-sepolia.json"));
const gate = JSON.parse(read("evidence/gate-run.json"));
const readmes = { "README.md": read("README.md"), "README.ms.md": read("README.ms.md") };

const SOCIAL = /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|youtu\.be|youtube\.com)\/[^\s)"'<>]+/g;

export function unsourcedUrls(text: string, record: typeof bip): string[] {
  const known = new Set<string>([
    ...record.buildInPublic.map((p: { url: string }) => p.url),
    ...(record.submissionPost ? [record.submissionPost.url] : []),
    ...(record.earlierSubmissionPosts ?? []).map((p: { url: string }) => p.url),
    ...record.youtube.map((y: { url: string }) => y.url),
  ]);
  return [...text.matchAll(SOCIAL)].map((m) => m[0]).filter((u) => !known.has(u));
}

// P9d: once the manual lane records a YouTube upload, the ▶︎ header link (first 25 lines) plays it, not a repo-relative mp4.
export function headerVideoHref(text: string): string | undefined {
  const head = text.split("\n").slice(0, 25).join("\n");
  return head.match(/<a href="([^"]+)">▶︎ video/)?.[1];
}

const VIDEO = /(?:https?:\/\/(?:youtu\.be|(?:www\.)?youtube\.com|(?:www\.)?loom\.com)\/[^\s)"'<>]+|[\w./-]+\.(?:mp4|mov|webm))/g;

/** Distinct video targets linked in the first `lines` lines (PL-40: a judge should see one video, not two). */
export function headVideos(text: string, lines = 60): string[] {
  const head = text.split("\n").slice(0, lines).join("\n");
  return [...new Set([...head.matchAll(VIDEO)].map((m) => m[0]))];
}

/** Every number the README quotes about the latest gate run. */
export function quotedGate(text: string) {
  const badge = text.match(/badge\/(?:tests|ujian)-(\d+)%20vitest%20%C2%B7%20(\d+)%20forge/);
  return {
    badge: badge ? { vitest: Number(badge[1]), forge: Number(badge[2]) } : undefined,
    vitest: text.match(/vitest[^\d]{0,20}(\d+)\s+(?:tests|ujian)\s+(?:in|dalam)\s+(\d+)/i)?.slice(1).map(Number),
    forge: text.match(/forge[^\d]{0,20}(\d+)\s+(?:tests|ujian)\s+(?:in|dalam)\s+(\d+)/i)?.slice(1).map(Number),
    playwright: Number(text.match(/Playwright[^|\n]*?\|?\s*(\d+)\s+(?:passed|lulus)/)?.[1]),
    run: text.includes(`\`${gate.run}\``),
  };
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
    it(`${name}: the head quotes the length of the recorded video and lists the current submission post`, () => {
      if (bip.youtube.length === 0) return;
      const head = text.split("\n").slice(0, 25).join("\n");
      expect(head).toContain(`▶︎ video, ${Math.round(bip.youtube.at(-1).seconds)} s`);
      if (bip.submissionPost) expect(text).toContain(bip.submissionPost.url);
    });
    it(`${name}: Traction quotes the recorded outside-caller count and block`, () => {
      const block = Number(traction.block).toLocaleString("en-US");
      const para = text.split("**Traction, 50 %")[1]?.split("\n\n")[0] ?? "";
      expect(para).toContain(block);
      expect(para).toContain(`**${traction.outsideCallers}**`);
      const day = new Date(traction.measuredAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      expect(para).toContain(name.endsWith("ms.md") ? day.replace("Dec", "Dis") : day);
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

  for (const [name, text] of Object.entries(readmes)) {
    it(`${name}: the README head links one video only`, () => {
      expect(headVideos(text)).toEqual(bip.youtube.length ? [bip.youtube.at(-1).url] : headVideos(text).slice(0, 1));
    });
    it(`${name}: badge, counts and run id match evidence/gate-run.json`, () => {
      const q = quotedGate(text);
      expect(q.badge).toEqual({ vitest: gate.vitest.tests, forge: gate.forge.tests });
      expect(q.vitest).toEqual([gate.vitest.tests, gate.vitest.files]);
      expect(q.forge).toEqual([gate.forge.tests, gate.forge.suites]);
      expect(q.playwright).toBe(gate.playwright.passed);
      expect(q.run).toBe(true);
    });
  }

  it("the gate record's forge count is the number of Foundry tests in contracts/test", () => {
    expect(gate.forge.tests).toBe(countForgeTests());
  });

  it("sabotage: a second video in the head and a stale badge are caught", () => {
    const two = '<a href="https://youtu.be/x">▶︎ video</a>\n[file](evidence/video/sharefeed-demo.mp4)';
    expect(headVideos(two)).toHaveLength(2);
    const stale = "badge/tests-247%20vitest%20%C2%B7%2045%20forge";
    expect(quotedGate(stale).badge).toEqual({ vitest: 247, forge: 45 });
    expect(quotedGate(stale).badge).not.toEqual({ vitest: gate.vitest.tests, forge: gate.forge.tests });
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
