# 0021 — Narrated demo video (v2) on top of the v1 pictures

Date: 2026-12-12 (MYT)

## Context
The v1 demo video (ADR for P7, `evidence/video/sharefeed-demo.mp4`) has burned captions and no audio track; the file X serves
for the 11 Dec submission post has no audio at all. Judged demo videos in this kind of event are narrated. The pictures are
still correct (recorded from the live site and real Base Sepolia calls); re-recording would change the numbers on screen.

## Decision
- Keep the v1 pictures. Add one narration line per caption cue (`content/video-v2/skrip.json`: `sari` = caption, `baca` =
  spoken spelling), same ElevenLabs voice and model as the Pegang v4 demo, generated with `vp suara`. Audio stays on the
  host (`content/video-v2/work/`, git-ignored).
- Line 2 also speaks the two SNDK feed rounds around the 1 → 8 change (759.84 before, 709.22 after; already in ADR 0002 and
  the README), so a viewer hears the evidence, not only the rule. Its caption is re-burned: `v2-caption.mjs` draws the same
  caption box (shared `captionCss`) on a transparent frame, overlaid on the whole segment; the new box is taller and as wide,
  so the v1 caption underneath does not show (frames read back, `evidence/video-v2.md`).
- Timeline (`scripts/video/v2-plan.mjs`, pure, tested): a scene is held on its last frame when its line runs longer than the
  scene; segments are trimmed 0.1 s early so the held frame still carries that scene's caption; v2 ends at the last caption
  cue (v1 ran 5.7 s of silent end card after it). Holds are whole frames after a CFR `fps` step (ffmpeg 7.1 ignores `tpad
  stop_duration` right after `trim`).
- End card: the repository line stays only when `gh repo view` reports PUBLIC at render time; otherwise a box in the end-card
  colour covers it (`config/video-v2.json endCard`).
- Loudness -16 LUFS (two-pass `loudnorm`, linear), AAC 48 kHz; at most 120 s. Render through `berat --resepi ffmpeg`.
- Values (lead, tail, edge, loudness, re-burned lines, cover box) live in `config/video-v2.json`.

## Rollback
The v1 file and its pipeline are unchanged (`record-demo.mjs` only imports the caption CSS from `captions.mjs` now). Drop
`config/video-v2.json`, `content/video-v2/`, `scripts/video/v2-*` and `tests/video-v2.test.ts`; the submission keeps v1.
