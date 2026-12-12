#!/usr/bin/env bash
# Packs @sharefeed/sdk into a tarball and proves a stranger can install and use it (P11d, ADR 0022).
# Usage: bash scripts/sdk/pack-check.sh [out-dir]          — pack, then install the local tarball in a clean folder
#        SDK_URL=<release asset url> bash scripts/sdk/pack-check.sh   — skip packing, install from the URL instead
# The clean folder is outside the repo (mktemp) and removed on exit. Needs node 22 + npm (registry for viem).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${1:-$(mktemp -d)}"
clean="$(mktemp -d)"
trap 'rm -rf "$clean"' EXIT

if [ -n "${SDK_URL:-}" ]; then
  src="$SDK_URL"
else
  (cd "$root/packages/sdk" && pnpm pack --pack-destination "$out" >/dev/null)
  src="$(ls "$out"/sharefeed-sdk-*.tgz | tail -1)"
  echo "tarball: $src ($(stat -c %s "$src") bytes, sha256 $(sha256sum "$src" | cut -c1-16))"
fi

cd "$clean"
npm init -y >/dev/null
npm i --no-audit --no-fund --loglevel=error "$src" >/dev/null
# SNDKc vector (evidence/vectors.json): token price 759.84 (8 decimals) at multiplier 8e18 → 94.98 per share.
node --input-type=module -e '
import { toSharePrice, tokenPrice, pendingAction, WAD } from "@sharefeed/sdk";
const share = toSharePrice(tokenPrice(75984000000n), 8n * WAD);
if (share !== 9498000000n) throw new Error("unexpected share price " + share);
const p = pendingAction({ uiMultiplier: 8n * WAD, newUIMultiplier: 8n * WAD, effectiveAt: 1795150800n }, 1795150801n);
console.log("import ok: toSharePrice(759.84, 8e18) =", share.toString(), "· SNDKc pending =", p.pending);
'
if grep -l "from \"\./[a-z0-9-]*\.ts\"" node_modules/@sharefeed/sdk/dist/*.d.ts; then echo "d.ts still imports .ts paths" >&2; exit 1; fi
echo "installed from: $src"
