#!/usr/bin/env bash
# Build GNU bash 3.2 (the bash that ships with macOS) from source and print the binary path.
# The CI gate then runs scripts/gerbang-ujian.sh under it, so a judge on a Mac runs the same shell we test.
# Version, URL and sha256 live in config/sharefeed.json (gate.bash32); nothing here is hard-coded.
# Usage: bash scripts/ci/bash32.sh <work-dir>   → prints <work-dir>/bash-<version>/bash on the last line.
set -euo pipefail
cd "$(dirname "$0")/../.."
work=${1:?usage: bash32.sh <work-dir>}
cfg() { node -e 'const g=require("./config/sharefeed.json").gate.bash32; console.log(g[process.argv[1]])' "$1"; }
version=$(cfg version); url=$(cfg url); sha=$(cfg sha256)
command -v bison >/dev/null || { echo "bash32.sh needs bison (apt-get install bison)" >&2; exit 1; }
mkdir -p "$work"
tgz="$work/bash-$version.tar.gz"
[ -f "$tgz" ] || curl -fsSL --retry 3 -o "$tgz" "$url"
echo "$sha  $tgz" | sha256sum -c - >&2
tar -xzf "$tgz" -C "$work"
src="$work/bash-$version"
# The 3.2 patch releases change parse.y, so the shipped y.tab.c is stale: bison regenerates it.
# Old C: modern compilers turn its implicit declarations into errors; keep them warnings.
( cd "$src" && CFLAGS="-O1 -std=gnu89 -w" ./configure --without-bash-malloc && make -s -j"$(nproc)" ) >"$work/build.log" 2>&1 \
  || { tail -30 "$work/build.log" >&2; echo "bash $version build failed" >&2; exit 1; }
"$src/bash" -c 'case "$BASH_VERSION" in 3.2.*) ;; *) echo "unexpected bash $BASH_VERSION" >&2; exit 1;; esac'
"$src/bash" --version | head -1 >&2
echo "$src/bash"
