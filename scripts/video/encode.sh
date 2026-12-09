#!/usr/bin/env bash
# Demo video encoder (P7): raw.webm from record-demo.mjs → H.264 MP4, 1920x1080, 30 fps, leading load time trimmed, captions as a
# soft subtitle track (they are also burned into the picture). No audio track: the video is captioned, without voice.
# Runs inside `berat --resepi ffmpeg --dari <dir>`: reads $KERJA/{raw.webm,cues.json,captions.srt}, writes $KELUAR/sharefeed-demo.mp4.
set -euo pipefail
in=${KERJA:-.}; out=${KELUAR:-.}
trim=$(sed -n 's/.*"trimStartS": *\([0-9.]*\).*/\1/p' "$in/cues.json")
[ -n "$trim" ] || { echo "trimStartS missing in cues.json" >&2; exit 1; }
ffmpeg -hide_banner -loglevel error -y -ss "$trim" -i "$in/raw.webm" -i "$in/captions.srt" \
  -map 0:v -map 1:s -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -r 30 -vf "scale=1920:1080:flags=lanczos" \
  -c:s mov_text -metadata:s:s:0 language=eng -movflags +faststart -an "$out/sharefeed-demo.mp4"
cp "$in/captions.srt" "$out/sharefeed-demo.srt"; cp "$in/captions.vtt" "$out/sharefeed-demo.vtt"
ffprobe -v error -show_entries format=duration:stream=codec_type,width,height -of compact "$out/sharefeed-demo.mp4"
