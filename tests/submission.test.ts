// P7 submission package: demo video config, caption formatting, recorded cast calls, form answers and the Bankr skill file.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM helper without type declarations
import { toSrt, toVtt } from "../scripts/video/captions.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const video = JSON.parse(read("config/video.json"));
const cast = JSON.parse(read("evidence/video/cast-calls.json"));
const deployments = read("deployments/base-sepolia.json").toLowerCase();

describe("demo video config", () => {
  it("planned length sits inside the allowed range", () => {
    const s = video.scenes.reduce((a: number, sc: { holdMs: number }) => a + sc.holdMs, 0) / 1000;
    expect(s).toBeGreaterThanOrEqual(video.durationMinS);
    expect(s).toBeLessThanOrEqual(video.durationMaxS - 10);
  });
  it("every scene has a caption and exactly one action", () => {
    for (const sc of video.scenes) {
      expect(sc.caption.trim().length).toBeGreaterThan(0);
      expect([sc.scroll, sc.terminal, sc.end].filter(Boolean)).toHaveLength(1);
    }
    expect(video.scenes.filter((s: { terminal?: boolean }) => s.terminal)).toHaveLength(1);
  });
  it("cast calls target contracts from the deployment record", () => {
    for (const c of video.castCalls) expect(deployments).toContain(c.address.toLowerCase());
  });
});

describe("recorded cast calls", () => {
  it("match the config call list", () => {
    expect(cast.chainId).toBe(84532);
    expect(cast.calls.map((c: { sig: string }) => c.sig)).toEqual(video.castCalls.map((c: { sig: string }) => c.sig));
  });
  it("ShareFeed answer = mirrored token price × 1e18 / 8e18, rounded down", () => {
    const answer = (sig: string, label: string) =>
      BigInt(cast.calls.find((c: { sig: string; label: string }) => c.sig === sig && c.label.startsWith(label)).output.split("\n")[1].split(" ")[0]);
    const lrd = "latestRoundData()(uint80,int256,uint256,uint256,uint80)";
    expect(answer(lrd, "ShareFeed SNDKc")).toBe((answer(lrd, "MockFeed SNDKc") * 10n ** 18n) / (8n * 10n ** 18n));
  });
});

describe("captions", () => {
  const cues = [
    { start: 0, end: 7.0004, text: "one" },
    { start: 3661.25, end: 3662.5, text: "two" },
  ];
  it("WebVTT", () => {
    expect(toVtt(cues)).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:07.000\none\n\n01:01:01.250 --> 01:01:02.500\ntwo\n");
  });
  it("SubRip", () => {
    expect(toSrt(cues)).toBe("1\n00:00:00,000 --> 00:00:07,000\none\n\n2\n01:01:01,250 --> 01:01:02,500\ntwo\n");
  });
});

describe("form answers and skill file", () => {
  const form = read("docs/hantar/HANTAR.md");
  const skill = read("content/bankr/sharefeed/SKILL.md");
  it("names the track, partner, entry type and testnet status the form offers", () => {
    for (const v of ["Programmable Stock Markets", "Bankr", "Build New", "Base Sepolia Testnet (not judged less favorably)"])
      expect(form).toContain(`\n${v}\n`);
  });
  it("keeps the owner's personal details out of the repo", () => {
    expect(form).toContain("{legal_name}");
    expect(form).toContain("{telegram_handle}");
  });
  it("skill file has name + description frontmatter and stays read-only", () => {
    expect(skill).toMatch(/^---\nname: sharefeed\ndescription: .+\n---\n/);
    expect(skill).toMatch(/no transactions/i);
    expect(skill).not.toMatch(/endorsed by|partnered with|in partnership with/i);
  });
  it("submission post fits one X post", () => {
    const post = read("docs/hantar/POS-HANTAR.md").trim();
    expect(post.length).toBeLessThanOrEqual(280);
    expect(post).toContain("@buildonbase");
  });
});
