#!/bin/bash
# Cron wrapper for the Base Sepolia mirror refresh (P4b, ADR 0007). Settings: config/sharefeed.json sepoliaDemo.mirror.
#   scripts/chain/mirror-cron.sh            one run (what cron calls): flock, node 22 by full path, append to the log
#   scripts/chain/mirror-cron.sh --line     print the crontab line
#   scripts/chain/mirror-cron.sh --install  add or replace the line tagged SHAREFEED-MIRROR in the user crontab
# Cron gives PATH=/usr/bin:/bin and no nvm, so nothing here relies on PATH beyond coreutils + python3 + flock.
# Undo: crontab -l | grep -v SHAREFEED-MIRROR | crontab -
set -u
REPO=$(cd "$(dirname "$0")/../.." && pwd)
SELF="$REPO/scripts/chain/mirror-cron.sh"
TAG="# SHAREFEED-MIRROR"

setting() { # setting <key> -> value from sepoliaDemo.mirror with a leading ~ expanded
  /usr/bin/python3 -c 'import json,os,sys; v=json.load(open(sys.argv[1]))["sepoliaDemo"]["mirror"][sys.argv[2]]; print(os.path.expanduser(v) if v.startswith("~") else v)' \
    "$REPO/config/sharefeed.json" "$1"
}

line() { echo "$(setting cron) /bin/bash $SELF >/dev/null 2>&1 $TAG"; }

case "${1:-}" in
  --line) line; exit 0 ;;
  --install)
    new=$(line) || exit 1
    { crontab -l 2>/dev/null | grep -v -F "$TAG"; echo "$new"; } | crontab - && echo "installed: $new"
    exit $? ;;
  "") ;;
  *) echo "usage: $0 [--line|--install]" >&2; exit 64 ;;
esac

NODE=$(setting nodeBin) && LOG=$(setting logFile) && LOCK=$(setting lockFile) || exit 1
mkdir -p "$(dirname "$LOG")" "$(dirname "$LOCK")"
if [ ! -x "$NODE" ]; then echo "$(date -u +%FT%TZ) node not found at $NODE (sepoliaDemo.mirror.nodeBin)" >>"$LOG"; exit 1; fi
cd "$REPO" || exit 1
exec 9>"$LOCK"
if ! /usr/bin/flock -n 9; then echo "$(date -u +%FT%TZ) previous run still holds $LOCK; skipped" >>"$LOG"; exit 0; fi
"$NODE" scripts/chain/deploy-sepolia.ts mirror >>"$LOG" 2>&1
rc=$?
echo "$(date -u +%FT%TZ) mirror exit $rc" >>"$LOG"
exit $rc
