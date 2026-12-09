#!/usr/bin/env bash
# Opens ONE pull request adding the Sharefeed skill to the Bankr skills catalog (ADR 0013). Idempotent:
# an existing PR from fork:branch is reported and nothing else runs. Values come from config/bankr-catalog.json.
# Usage: bash scripts/bankr/pr.sh [--dry-run]   (--dry-run builds and checks the commit in a temp clone, no push, no PR)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
cfg() { node -e "const c=require('$ROOT/config/bankr-catalog.json');const v=$1;process.stdout.write(String(v))"; }
SLUG=$(cfg c.slug); OUT=$(cfg c.outDir); UP=$(cfg c.pr.upstream); FORK=$(cfg c.pr.fork); BR=$(cfg c.pr.branch)
BASE=$(cfg c.pr.base); TITLE=$(cfg c.pr.title); BODY="$ROOT/$(cfg c.pr.bodyFile)"; AUTHOR=$(cfg c.pr.authorName)
INTENT=$(cfg c.pr.intentFile); INTENT="${INTENT/#\~/$HOME}"
TRAILER=$(cfg c.pr.trailer); DECIDED=$(cfg c.pr.trailerDecided)
[ -n "${SHAREFEED_PR_TRAILER+x}" ] && TRAILER="$SHAREFEED_PR_TRAILER"   # dry-run only: try a variant without editing config
OWNER="${FORK%%/*}"

existing() { gh pr list -R "$UP" --head "$BR" --author "$OWNER" --state all --json url,state --jq '.[0].url // empty'; }
URL=$(existing)
if [ -n "$URL" ]; then echo "PR exists: $URL"; mkdir -p "$(dirname "$INTENT")"; echo "$URL" > "$INTENT"; exit 0; fi
if [ -f "$INTENT" ] && [ -s "$INTENT" ] && ! grep -q '^https://' "$INTENT"; then
  echo "intent without URL (earlier run stopped after push?): $(cat "$INTENT")"; echo "reconciling: no PR found, continuing"
fi

node "$ROOT/scripts/bankr/catalog.mjs" --check
gh repo view "$FORK" --json name >/dev/null 2>&1 || gh repo fork "$UP" --clone=false
[ "$DRY" = 1 ] || gh repo sync "$FORK" --branch "$BASE"

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
git clone -q --filter=blob:none "https://github.com/$FORK.git" "$TMP/skills"
cd "$TMP/skills"
git remote add upstream "https://github.com/$UP.git"; git fetch -q upstream "$BASE"
git switch -q -c "$BR" "upstream/$BASE"
[ -e "$SLUG" ] && { echo "upstream already has a $SLUG folder; stop"; exit 1; }
mkdir "$SLUG"; cp "$ROOT/$OUT/$SLUG/"{SKILL.md,catalog.json,logo.svg} "$SLUG/"
node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs';
const { addReadmeRow } = await import('$ROOT/scripts/bankr/catalog.mjs');
writeFileSync('README.md', addReadmeRow(readFileSync('README.md','utf8'), readFileSync('$ROOT/$OUT/README-row.md','utf8'), '$SLUG'));"
git add -A
N=$(git diff --cached --name-only | wc -l); git diff --cached --stat | tail -1
[ "$N" = 4 ] || { echo "expected 4 changed files, got $N"; exit 1; }
ID=$(gh api "users/$AUTHOR" --jq .id)
git -c user.name="$AUTHOR" -c user.email="$ID+$AUTHOR@users.noreply.github.com" commit -q -m "$TITLE" ${TRAILER:+-m "$TRAILER"}
# House outside-PR check. With no trailer by recorded choice, its only allowed finding is the missing D50 trailer line.
if ! CHK=$(cd "$HOME/gilap" && python3 -m gilap sumbang --periksa "$TMP/skills" --asas "upstream/$BASE" 2>&1); then
  echo "$CHK"
  OTHER=$(printf '%s\n' "$CHK" | grep '✗' | grep -v "tiada trailer 'Co-Authored-By: Claude' (D50)" || true)
  if [ -n "$OTHER" ] || [ -n "$TRAILER" ] || [ "$DECIDED" != true ]; then echo "gilap sumbang blocks this commit"; exit 1; fi
  echo "accepted: no trailer by recorded choice (ADR 0013)"
else echo "$CHK"; fi
[ "$DRY" = 1 ] && { echo "dry run: commit $(git rev-parse --short HEAD) checked, nothing pushed"; exit 0; }

[ "$DECIDED" = true ] || { echo "trailer choice not recorded (config pr.trailerDecided); not pushing"; exit 1; }
[ -z "${SHAREFEED_PR_TRAILER+x}" ] || { echo "SHAREFEED_PR_TRAILER is for --dry-run only"; exit 1; }
mkdir -p "$(dirname "$INTENT")"; echo "pushing $FORK:$BR $(git rev-parse HEAD) $(date -u +%FT%TZ)" > "$INTENT"
git push -q "https://github.com/$FORK.git" "$BR"
URL=$(gh pr create -R "$UP" --base "$BASE" --head "$OWNER:$BR" --title "$TITLE" --body-file "$BODY")
echo "$URL" > "$INTENT"; echo "PR opened: $URL"
