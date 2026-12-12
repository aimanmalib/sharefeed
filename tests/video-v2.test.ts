// Narrated demo video v2 (ADR 0021): the narration script follows the v1 captions line by line, the timeline never cuts a
// line short, the changed caption is re-burned, the repository link stays off the end card while the repo is private, and the
// spoken feed rounds equal the mainnet record.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM helper without type declarations
import { parseSrt, toSrt } from "../scripts/video/captions.mjs";
// @ts-expect-error plain ESM helper without type declarations
import { finalArgs, mixArgs, outputCues, planTimeline, toOutTime } from "../scripts/video/v2-plan.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const cfg = JSON.parse(read("config/video-v2.json"));
const srcText = read(cfg.sourceSrt);
const cues = parseSrt(srcText);
const lines: { id: string; sari: string; baca: string }[] = JSON.parse(read(`${cfg.narration}/skrip.json`)).baris;
const garis = JSON.parse(read(`${cfg.narration}/garis.json`));
const p1 = JSON.parse(read("evidence/mainnet-p1.json"));
// Fixed narration lengths (s) shaped like the recorded takes: one line far longer than its scene, the rest near their scenes.
const VOICE = [7.55, 16.12, 6.69, 6.84, 7.55, 5.07, 7.81, 7.08, 4.91, 2.77];
const plan = planTimeline({ cues, voiceS: VOICE, sourceEndS: cfg.sourceEndS, leadS: cfg.leadS, tailS: cfg.tailS, edgeS: cfg.edgeS });
const opts = (cover: unknown) => ({ reburn: [{ png: "caption-b02.png", segment: 1 }], cover, coverFromS: toOutTime(plan, cfg.endCard.fromSourceS),
  fps: cfg.fps, width: cfg.width, height: cfg.height, audio: cfg.audio });

describe("narration script", () => {
  it("one line per v1 caption cue; captions unchanged except the two named lines", () => {
    expect(lines).toHaveLength(cues.length);
    const changed = lines.filter((l, i) => l.sari !== cues[i].text).map((l) => l.id);
    expect(changed).toEqual(["b02", "b10"]);
  });
  it("every changed in-scene caption is re-burned (the end card is covered instead)", () => {
    const reburn = cfg.captionReburn.map((r: { line: string }) => r.line);
    expect(reburn).toEqual(["b02"]);
  });
  it("line 2 speaks the feed rounds around the SNDKc change exactly as recorded on mainnet", () => {
    // Every feed answer in the mainnet record (8 decimals) at 2 decimals.
    const answers = [...JSON.stringify(p1).matchAll(/"answer":"(\d+)"/g)].map((m) => (Number(m[1]) / 1e8).toFixed(2));
    const line2 = lines[1]!;
    for (const n of ["759.84", "709.22"]) {
      expect(answers).toContain(n);
      expect(line2.sari).toContain(n);
      expect(line2.baca).toContain(n);
    }
    expect(line2.baca).toContain("from 1 to 8");
  });
  it("same voice and model as the Pegang v4 demo; no audio committed", () => {
    expect(garis.video.suara).toEqual({ id: "Ote1SdIQw1HEueVQdGnX", model: "eleven_v3", bahasa: "en" });
    expect(read(".gitignore")).toMatch(/^content\/video-v2\/work\/$/m);
  });
  it("captions round-trip through the SubRip parser", () => {
    expect(toSrt(cues)).toBe(srcText);
  });
});

describe("timeline", () => {
  it("no line is cut: each voice ends inside its segment, scenes never shorten", () => {
    plan.segments.forEach((s: { outStart: number; length: number; voiceAt: number; voiceS: number; hold: number }, i: number) => {
      expect(s.voiceAt + s.voiceS + cfg.tailS).toBeLessThanOrEqual(s.outStart + s.length + 1e-6);
      const scene = (i + 1 < cues.length ? cues[i + 1].start : cfg.sourceEndS) - cues[i].start;
      expect(s.length).toBeGreaterThanOrEqual(scene - 1e-6);
      expect(s.hold).toBeGreaterThanOrEqual(cfg.edgeS - 1e-6);
    });
  });
  it("segments are contiguous and the total stays within the entry limit", () => {
    plan.segments.forEach((s: { outStart: number; length: number }, i: number) => {
      if (i) expect(s.outStart).toBeCloseTo(plan.segments[i - 1].outStart + plan.segments[i - 1].length, 3);
    });
    expect(plan.totalS).toBeLessThanOrEqual(cfg.maxDurationS);
    expect(plan.totalS).toBeCloseTo(plan.segments.at(-1).outStart + plan.segments.at(-1).length, 3);
  });
  it("a long line holds its scene (line 2 runs past its 7 s scene)", () => {
    expect(plan.segments[1].hold).toBeGreaterThan(5);
  });
  it("rejects a narration count that does not match the cues", () => {
    expect(() => planTimeline({ cues, voiceS: VOICE.slice(1), sourceEndS: 80, leadS: 0, tailS: 0, edgeS: 0.1 })).toThrow(/narration lines/);
  });
  it("maps source time into the stretched output", () => {
    expect(toOutTime(plan, 0)).toBe(0);
    expect(toOutTime(plan, cues[2].start + 1)).toBeCloseTo(plan.segments[2].outStart + 1, 3);
  });
});

describe("ffmpeg arguments", () => {
  it("private repo: the end-card link is covered from the end card's first frame; public: no cover", () => {
    const priv = finalArgs(plan, opts(cfg.endCard.cover)).join(" ");
    expect(priv).toContain(`drawbox=x=${cfg.endCard.cover.x}:y=${cfg.endCard.cover.y}`);
    expect(priv).toContain(`gte(t,${toOutTime(plan, cfg.endCard.fromSourceS)})`);
    expect(finalArgs(plan, opts(null)).join(" ")).not.toContain("drawbox");
  });
  it("the re-burned caption covers exactly line 2's segment", () => {
    const s = plan.segments[1];
    expect(finalArgs(plan, opts(null)).join(" ")).toContain(`between(t,${s.outStart},${Math.round((s.outStart + s.length) * 1000) / 1000})`);
  });
  it("every segment is trimmed and held on its last frame (whole frames); audio is loudness-normalised to the config target", () => {
    const a = finalArgs(plan, opts(null)).join(" ");
    expect(a.match(/fps=30,tpad=stop_mode=clone:stop=\d+\[/g)).toHaveLength(cues.length);
    expect(a).not.toContain("stop_duration");
    expect(a).toContain(`loudnorm=I=${cfg.audio.targetLufs}:TP=${cfg.audio.truePeakDb}`);
    expect(a).toContain(`-ar ${cfg.audio.sampleRate}`);
  });
  it("each narration line is delayed to its slot", () => {
    const m = mixArgs(plan, lines.map((l) => `${l.id}.mp3`), 48000).join(" ");
    plan.segments.forEach((s: { voiceAt: number }) => expect(m).toContain(`adelay=${Math.round(s.voiceAt * 1000)}:all=1`));
  });
  it("output captions: end card adds the repository link only when given", () => {
    expect(outputCues(plan, lines).at(-1).text).toBe("sharefeed.sasateguh.com");
    expect(outputCues(plan, lines, cfg.endCard.repoLink).at(-1).text).toBe(`sharefeed.sasateguh.com · ${cfg.endCard.repoLink}`);
    expect(lines.map((l) => l.sari).join(" ")).not.toMatch(/github\.com/);
  });
});
