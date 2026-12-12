# Demo video v2 (narrated): measurements (2026-12-12)

Built by `scripts/video/v2-plan.mjs` → `v2-caption.mjs` → `v2-render.sh` (ADR 0021) from the v1 recording
`evidence/video/sharefeed-demo.mp4` and the narration script `content/video-v2/skrip.json`. The MP4 is in the owner file drop
(`sharefeed-demo-v2-bersuara.mp4`, with `.srt`), not in the repo. v1 is unchanged.

| File | Video | Audio | Integrated | LRA | True peak | sha256 (first 12) |
|---|---|---|---|---|---|---|
| `sharefeed-demo-v2-bersuara.mp4` | h264 1920x1080, 30 fps, 90.100 s | AAC 48 kHz stereo, 90.101 s | -16.0 LUFS | 4.3 LU | -2.3 dBFS | 81a38015ec41 |

- Rendered on a pool machine through `berat --resepi ffmpeg` (ffmpeg 7.1, 135 s), not on the host. `ffprobe`: one video
  stream and one audio stream; video and audio lengths differ by 1 ms. Loudness: two-pass `loudnorm` (narration measured
  -17.10 LUFS, then linear gain to -16), `ebur128` on the output above.
- First render: the video stream was 76.9 s against 90.1 s of audio (ffmpeg 7.1 ignored `tpad stop_duration` right after
  `trim`; ffmpeg 6.1 on the host did not). Fixed with a CFR `fps` step and holds counted in frames; checked on 7.1 with a
  10 s clip (3.0 s → 5.5 s as planned) before the full render.
- Repository visibility at render time (`gh repo view aimanmalib/sharefeed --json visibility`, 09:42 UTC): PUBLIC, so the
  end card keeps the recorded `github.com/aimanmalib/sharefeed` line and the caption file lists it. While private, the
  plan draws a box in the end-card colour over that line (`config/video-v2.json endCard`).

## Narration

ElevenLabs `eleven_v3`, voice `Ote1SdIQw1HEueVQdGnX` (same voice and model as the Pegang v4 demo), one take per caption cue,
generated with `vp suara content/video-v2` (audio cached under `content/video-v2/work/`, git-ignored). Five lines were taken
again after the per-line check heard «basement» (Base mainnet), «share fee», «Speeds», «replace split» and «Chefit»; the
`baca` spellings in `skrip.json` are the final ones.

Final transcription (ElevenLabs Scribe `scribe_v1`, on the audio of the rendered MP4):

> Coinbase B20 tokenize stocks on Base Count Tokens. A multiplier says how many shares one token is. On November 20th, the
> SNDKC multiplier went from one to eight. The Coinbase feed read 759.84 before and 709.22 after. It prices one token, so one
> share is the price divided by eight. Live from the Base Main Network in your browser, token price, multiplier, and share
> equivalent price. NVDAC sits a little above one after dividends. Any scheduled change shows here before it applies. Across
> the one-to-eight split, a naive Share TWAP blends old and new shares. Share feed averages in today's shares. Share feed on
> Base Sepolia speaks Aggregator V3. Swap the feed address, keep your code. These are real calls. The share feed answer is the
> mirrored token price divided by eight. Pending action warns before the split in the replay. Solidity and a TypeScript SDK
> share one test vector file. Stale or non-positive prices revert by name. No trading, no token, no transfers. Read-only on
> Mainnet, Testnet contracts only. Sharefeed.sasateguh.com.

All ten lines are present in order. The numbers: «759.84» and «709.22» exactly (SNDK feed rounds at the change, block
−1 and +1, `evidence/mainnet-p1.json` answers 75984100000 and 70921999992 at 8 decimals); the multiplier change is spoken
«from one to eight» (line 2) and «one-to-eight split» (line 5). «tokenize», «SNDKC», «NVDAC», «Share feed» are the
transcriber's spellings.

## Timeline (output seconds)

| Line | Scene | Output | Held | Voice |
|---|---|---|---|---|
| b01 | hero | 0.000–8.299 | 1.297 | 7.549 |
| b02 | hero, re-burned caption with the two feed rounds | 8.299–25.167 | 9.957 | 16.118 |
| b03 | live SNDKc | 25.167–34.475 | 0.100 | 6.687 |
| b04 | live NVDAc | 34.475–42.069 | 0.423 | 6.844 |
| b05 | TWAP across the split | 42.069–51.110 | 0.100 | 7.549 |
| b06 | Base Sepolia feeds | 51.110–59.142 | 0.100 | 5.068 |
| b07 | recorded `cast call` scene | 59.142–70.211 | 0.100 | 7.811 |
| b08 | for builders | 70.211–78.040 | 0.897 | 7.079 |
| b09 | what it does not do | 78.040–84.072 | 0.100 | 4.911 |
| b10 | end card | 84.072–90.101 | 0.100 | 2.769 |

## Frames read back

- Frames 150, 660, 1800, 2640 (5 s, 22 s, 60 s, 88 s): hero with caption 1; hero held with the re-burned caption 2 (both
  numbers visible); the `cast call` scene with caption 7; the end card (logo, site, repository line).
- Frames 753–760 (25.1–25.3 s, the cut from line 2 to line 3): the re-burned caption until the cut, then caption 3; no
  edge of the v1 caption 2 shows.
