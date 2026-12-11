#!/usr/bin/env bash
# Heavy repository gate (runs on Depot CI, see .depot/workflows/gerbang.yml). Offline: no RPC calls from tests.
# Fails when forge, vitest or Playwright collects ZERO tests, and prints the counts. No --passWithNoTests.
set -euo pipefail

# Git hooks export GIT_DIR and friends; tests that run git in temp folders must never see them.
while IFS= read -r v; do unset "$v"; done < <(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p')

cd "$(dirname "$0")/.."
echo "gerbang-ujian: bash $BASH_VERSION"
[ -d "$HOME/.foundry/bin" ] && PATH="$HOME/.foundry/bin:$PATH"
step() { printf '\n== %s\n' "$*"; }
need_tests() {  # $1 = runner, $2 = count
  echo "$1 tests collected: $2"
  [ "$2" -gt 0 ] 2>/dev/null || { echo "$1 collected 0 tests — gate fails" >&2; exit 1; }
}

step typecheck
pnpm typecheck
pnpm exec tsc -p tsconfig.json

step "vitest (repo + packages)"
pnpm exec vitest run --reporter=dot --reporter=json --outputFile=.vitest-result.json
n=$(node -e 'const r=require("./.vitest-result.json"); if(!r.success) process.exit(1); console.log(r.numTotalTests)')
need_tests vitest "$n"

step foundry
command -v forge >/dev/null || { echo "forge not found" >&2; exit 1; }
(
  cd contracts
  forge build
  out=$(forge test 2>&1) || { echo "$out" | tail -40; exit 1; }
  echo "$out" | tail -3
  n=$(echo "$out" | sed -n 's/.*: \([0-9][0-9]*\) tests passed, 0 failed.*/\1/p' | tail -1)
  need_tests forge "${n:-0}"
  min=$(node -e 'console.log(require("../config/sharefeed.json").gate.contractLineCoverageMinPct)')
  forge coverage --report lcov --report-file lcov.info --no-match-coverage '(test|script|lib)/' >/dev/null
  pct=$(awk -F: '/^SF:/{src=($2 ~ /^src\//)} src&&/^LF:/{lf+=$2} src&&/^LH:/{lh+=$2} END{if(lf==0)print 0; else printf "%.2f", 100*lh/lf}' lcov.info)
  echo "contracts/src line coverage: ${pct}% (min ${min}%)"
  awk -v p="$pct" -v m="$min" 'BEGIN{exit !(p+0 >= m+0)}' || { echo "coverage below ${min}%" >&2; exit 1; }
)

step "demo site: build + Playwright (WebKit iPhone 13, WebKit 320, Chromium 1440)"
pnpm --filter @sharefeed/web build
CI=1 pnpm exec playwright test || { echo "playwright failed" >&2; exit 1; }
n=$(node -e 'const r=require("./.playwright-result.json"); console.log(r.stats.expected + r.stats.flaky)')
need_tests playwright "$n"

echo; echo "gerbang-ujian: PASS"
