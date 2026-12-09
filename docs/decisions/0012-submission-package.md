# 0012 — Submission package: form answers, Bankr skill file, captioned demo video

- Date: 2026-12-10 (MYT)
- Status: accepted

## Context
The event takes an X post with a video plus a submission form (form structure read on 9 Dec 2026). Sharefeed is a second
entry from the same owner, in the Programmable Stock Markets track. The video must show the real product; entry videos use
no cloned voice. The live site sends a CSP that forbids inline styles. Base Sepolia reads are free and need no key.

## Decision
- `docs/hantar/HANTAR.md` answers every form field in form order. The owner's legal name and Telegram handle stay as
  `{legal_name}` / `{telegram_handle}`, filled at the form, never stored in the repo. Metrics are honest: calls from the
  two project wallets are left out; the outside-caller count is read from the live counter on the day.
- `content/bankr/sharefeed/SKILL.md`: read-only skill (eth_call only, no signatures, no advice), Bankr catalog frontmatter.
- Demo video = captions only, no audio track. `scripts/video/cast-calls.sh` records real Base Sepolia `cast call`s at one
  block (`evidence/video/cast-calls.json`); `scripts/video/record-demo.mjs` records the LIVE site in Chromium at
  1920 × 1080 with Playwright and burns the captions in; `scripts/video/encode.sh` makes the H.264 MP4 with a soft
  subtitle track, run off the host with `berat --resepi ffmpeg`. Scenes, captions, timings and calls live in
  `config/video.json`. The recorder sets `bypassCSP` so only its own caption overlay can carry inline styles.
- The MP4 (≈ 4 MB) is committed under `evidence/video/` so the README can link it, and copied to the owner's upload folder.

## Rollback
Delete `evidence/video/sharefeed-demo.*` and the README links; re-record by editing `config/video.json` and running the three
scripts. Removing the skill file or form answers has no effect on code or the live site.
