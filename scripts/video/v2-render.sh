#!/usr/bin/env bash
# Narrated demo video v2 (ADR 0021): renders the stage folder written by v2-plan.mjs (+ v2-caption.mjs PNGs).
# Runs inside `berat --resepi ffmpeg --dari <stage>`: reads $KERJA, writes $KELUAR/<OUT>, <OUT_SRT> and measure.txt.
# Pass 1 mixes the narration, pass 2 measures loudness, pass 3 encodes video + normalised audio (linear loudnorm), then the
# output is measured again (ffprobe streams + ebur128 summary).
set -euo pipefail
in=${KERJA:-.}; out=${KELUAR:-.}
cd "$in"
# shellcheck disable=SC1091
. ./audio.conf
mapfile -t MIX < mix-args.txt
ffmpeg -hide_banner -loglevel error -y "${MIX[@]}" narration.wav
ln=$(ffmpeg -hide_banner -i narration.wav -af "loudnorm=I=$TARGET_I:TP=$TARGET_TP:LRA=$TARGET_LRA:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
val() { printf '%s\n' "$ln" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p"; }
measured="measured_I=$(val input_i):measured_TP=$(val input_tp):measured_LRA=$(val input_lra):measured_thresh=$(val input_thresh):offset=$(val target_offset)"
mapfile -t FIN < final-args.txt
for i in "${!FIN[@]}"; do FIN[$i]=${FIN[$i]//__LN__/$measured}; done
ffmpeg -hide_banner -loglevel error -y "${FIN[@]}" "$out/$OUT"
cp "$OUT_SRT" plan.json "$out/"
{
  echo "pass-2 narration: $measured"
  ffprobe -v error -show_entries format=duration:stream=index,codec_type,codec_name,width,height,sample_rate,channels,duration -of compact "$out/$OUT"
  ffmpeg -hide_banner -nostats -i "$out/$OUT" -map 0:a -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary:/,$p'
  sha256sum "$out/$OUT"
} | tee "$out/measure.txt"
