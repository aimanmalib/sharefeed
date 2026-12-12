// Narrated demo video v2 (ADR 0021): timeline and ffmpeg arguments. The pictures of the v1 recording are kept; each caption cue
// gets one narration line, and a scene is held on its last frame when its line runs longer than the scene.
// Pure functions are exported for tests; the CLI writes a stage folder that scripts/video/v2-render.sh renders inside
// `berat --resepi ffmpeg` (no node needed there).
// Usage (host): node scripts/video/v2-plan.mjs <stage-dir> --visibility PRIVATE|PUBLIC
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSrt, toSrt } from "./captions.mjs";

const r3 = (x) => Math.round(x * 1000) / 1000;

// cues: [{start,end}] from the source captions; voiceS: narration length per cue (s); sourceEndS: source video length.
// Segment i covers source [cue_i.start, next cue start | sourceEndS), trimmed edgeS before its end so the frozen frame still
// shows cue i's caption. Output length = max(scene length, leadS + voice + tailS).
export function planTimeline({ cues, voiceS, sourceEndS, leadS, tailS, edgeS }) {
  if (cues.length !== voiceS.length) throw new Error(`cues ${cues.length} ≠ narration lines ${voiceS.length}`);
  let t = 0;
  const segments = cues.map((c, i) => {
    const srcStart = c.start;
    const srcEnd = i + 1 < cues.length ? cues[i + 1].start : sourceEndS;
    const trimEnd = srcEnd - edgeS;
    if (trimEnd <= srcStart) throw new Error(`cue ${i + 1}: scene shorter than edgeS`);
    const length = Math.max(srcEnd - srcStart, leadS + voiceS[i] + tailS);
    const seg = { srcStart: r3(srcStart), trimEnd: r3(trimEnd), outStart: r3(t), length: r3(length),
      hold: r3(length - (trimEnd - srcStart)), voiceAt: r3(t + leadS), voiceS: r3(voiceS[i]) };
    t += length;
    return seg;
  });
  return { segments, totalS: r3(t) };
}

// Source time → output time (a source moment inside segment i keeps its offset from the segment start).
export function toOutTime(plan, srcS) {
  const seg = [...plan.segments].reverse().find((s) => s.srcStart <= srcS);
  if (!seg) throw new Error(`source time ${srcS} before the first segment`);
  return r3(seg.outStart + Math.min(srcS - seg.srcStart, seg.length));
}

// Arguments for the narration mix: every line delayed to its slot, summed, padded to the video length (PCM WAV).
export function mixArgs(plan, files, sampleRate) {
  const ins = files.flatMap((f) => ["-i", f]);
  const chains = plan.segments.map((s, i) =>
    `[${i}:a]aresample=${sampleRate},aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round(s.voiceAt * 1000)}:all=1[a${i}]`);
  const mix = `${plan.segments.map((_, i) => `[a${i}]`).join("")}amix=inputs=${files.length}:normalize=0:duration=longest,` +
    `apad=whole_dur=${plan.totalS},atrim=0:${plan.totalS},aformat=channel_layouts=stereo[a]`;
  return [...ins, "-filter_complex", [...chains, mix].join(";"), "-map", "[a]", "-ar", String(sampleRate), "-c:a", "pcm_s16le"];
}

// Final arguments: input 0 = source MP4, 1 = narration WAV, 2.. = re-burned caption PNGs. "__LN__" in the audio chain is
// replaced by the measured loudnorm values in v2-render.sh (two-pass loudness normalisation).
export function finalArgs(plan, { reburn = [], cover = null, coverFromS = 0, fps, width, height, audio }) {
  const n = plan.segments.length;
  const v = [`[0:v]split=${n}${plan.segments.map((_, i) => `[s${i}]`).join("")}`];
  // Hold = whole frames after a CFR fps step (tpad stop_duration right after trim adds nothing on ffmpeg 7.1, measured on the
  // pool machine; frame counts work on 6.1 and 7.1). Frames are counted from the output clock so rounding does not drift.
  const f = (t) => Math.round(t * fps);
  plan.segments.forEach((s, i) => {
    const hold = Math.max(1, f(s.outStart + s.length) - f(s.outStart) - f(s.trimEnd - s.srcStart));
    v.push(`[s${i}]trim=start=${s.srcStart}:end=${s.trimEnd},setpts=PTS-STARTPTS,fps=${fps},tpad=stop_mode=clone:stop=${hold}[v${i}]`);
  });
  v.push(`${plan.segments.map((_, i) => `[v${i}]`).join("")}concat=n=${n}:v=1:a=0,fps=${fps},scale=${width}:${height}[c0]`);
  let last = "c0";
  reburn.forEach((r, k) => {
    const s = plan.segments[r.segment];
    v.push(`[${last}][${2 + k}:v]overlay=0:0:shortest=1:enable='between(t,${s.outStart},${r3(s.outStart + s.length)})'[c${k + 1}]`);
    last = `c${k + 1}`;
  });
  if (cover) {
    v.push(`[${last}]drawbox=x=${cover.x}:y=${cover.y}:w=${cover.w}:h=${cover.h}:color=${cover.color}@1:t=fill:enable='gte(t,${coverFromS})'[cv]`);
    last = "cv";
  }
  v.push(`[1:a]loudnorm=I=${audio.targetLufs}:TP=${audio.truePeakDb}:LRA=${audio.lra}:__LN__:linear=true,aresample=${audio.sampleRate}[aout]`);
  const ins = ["-i", "source.mp4", "-i", "narration.wav", ...reburn.flatMap((r) => ["-loop", "1", "-i", r.png])];
  return [...ins, "-filter_complex", v.join(";"), "-map", `[${last}]`, "-map", "[aout]", "-t", String(plan.totalS),
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(fps),
    "-c:a", "aac", "-b:a", audio.bitrate, "-ar", String(audio.sampleRate), "-movflags", "+faststart"];
}

// Output captions: one cue per segment with the narration line's caption text (the end card adds the repo link when public).
export function outputCues(plan, lines, endExtra = "") {
  return plan.segments.map((s, i) => ({ start: s.outStart, end: r3(s.outStart + s.length),
    text: i === lines.length - 1 && endExtra ? `${lines[i].sari} · ${endExtra}` : lines[i].sari }));
}

function cli() {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const args = process.argv.slice(2);
  const stage = args[0];
  const visibility = args[args.indexOf("--visibility") + 1];
  if (!stage || !["PRIVATE", "PUBLIC"].includes(visibility)) throw new Error("usage: v2-plan.mjs <stage-dir> --visibility PRIVATE|PUBLIC");
  const cfg = JSON.parse(readFileSync(join(root, "config/video-v2.json"), "utf8"));
  const lines = JSON.parse(readFileSync(join(root, cfg.narration, "skrip.json"), "utf8")).baris;
  const cues = parseSrt(readFileSync(join(root, cfg.sourceSrt), "utf8"));
  const voice = lines.map((l) => join(root, cfg.narration, "work/suara", `${l.id}.mp3`));
  const voiceS = voice.map((f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString()));
  const plan = planTimeline({ cues, voiceS, sourceEndS: cfg.sourceEndS, leadS: cfg.leadS, tailS: cfg.tailS, edgeS: cfg.edgeS });
  if (plan.totalS > cfg.maxDurationS) throw new Error(`video ${plan.totalS} s > ${cfg.maxDurationS} s`);
  mkdirSync(stage, { recursive: true });
  const isPublic = visibility === "PUBLIC";
  const reburn = cfg.captionReburn.map((r) => ({ ...r, segment: lines.findIndex((l) => l.id === r.line) }));
  const fin = finalArgs(plan, { reburn, cover: isPublic ? null : cfg.endCard.cover, coverFromS: toOutTime(plan, cfg.endCard.fromSourceS),
    fps: cfg.fps, width: cfg.width, height: cfg.height, audio: cfg.audio });
  voice.forEach((f, i) => copyFileSync(f, join(stage, `${lines[i].id}.mp3`)));
  copyFileSync(join(root, cfg.source), join(stage, "source.mp4"));
  copyFileSync(join(root, "scripts/video/v2-render.sh"), join(stage, "render.sh"));
  writeFileSync(join(stage, "mix-args.txt"), `${mixArgs(plan, lines.map((l) => `${l.id}.mp3`), cfg.audio.sampleRate).join("\n")}\n`);
  writeFileSync(join(stage, "final-args.txt"), `${fin.join("\n")}\n`);
  writeFileSync(join(stage, "audio.conf"), `TARGET_I=${cfg.audio.targetLufs}\nTARGET_TP=${cfg.audio.truePeakDb}\nTARGET_LRA=${cfg.audio.lra}\nOUT=${cfg.output}\nOUT_SRT=${cfg.outputSrt}\n`);
  writeFileSync(join(stage, cfg.outputSrt), toSrt(outputCues(plan, lines, isPublic ? cfg.endCard.repoLink : "")));
  writeFileSync(join(stage, "plan.json"), `${JSON.stringify({ visibility, ...plan }, null, 1)}\n`);
  console.log(`${stage}: ${plan.segments.length} segments, ${plan.totalS} s, held ${r3(plan.segments.reduce((a, s) => a + s.hold, 0))} s, end-card cover ${isPublic ? "off" : "on"}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) cli();
