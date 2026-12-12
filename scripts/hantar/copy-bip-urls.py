#!/usr/bin/env python3
"""Copies the Sharefeed URLs recorded by the manual (Pegang) lane into evidence/build-in-public.json.

Source (outside the repo, written by the manual lane): ~/.local/share/pegang/j4/bip-urls.json keys `sharefeed[]` and
`sharefeedSubmission`, and ~/.local/share/pegang/j4/youtube.json key `sharefeed[]`. Nothing is typed by hand: the README
may only link x.com / youtu.be URLs that are in the copy, and tests/readme-sources.test.ts enforces that.
Usage: python3 scripts/hantar/copy-bip-urls.py [--src-dir DIR]
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
src = Path(sys.argv[sys.argv.index("--src-dir") + 1] if "--src-dir" in sys.argv else Path.home() / ".local/share/pegang/j4")
bip = json.loads((src / "bip-urls.json").read_text())
yt = json.loads((src / "youtube.json").read_text()) if (src / "youtube.json").exists() else {}
pick = lambda x: {k: x[k] for k in ("url", "sentAt") if k in x}
rec = {
    "$comment": "Copied by scripts/hantar/copy-bip-urls.py from the manual lane's records (bip-urls.json, youtube.json). Do not edit by hand; rerun the script.",
    "copiedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "buildInPublic": [pick(x) for x in bip.get("sharefeed", [])],
    "submissionPost": pick(bip["sharefeedSubmission"]) if bip.get("sharefeedSubmission") else None,
    # A re-post (e.g. the narrated video v2) names the post it replaces in `ganti`; the older post stays public on X,
    # so the README may still list it as dated history.
    "earlierSubmissionPosts": [{"url": bip["sharefeedSubmission"]["ganti"]}] if (bip.get("sharefeedSubmission") or {}).get("ganti") else [],
    "youtube": [dict(pick(x), seconds=x.get("tempoh_s")) for x in yt.get("sharefeed", [])],
}
out = ROOT / "evidence/build-in-public.json"
out.write_text(json.dumps(rec, indent=2, ensure_ascii=False) + "\n")
print(json.dumps(rec))
