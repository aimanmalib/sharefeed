#!/usr/bin/env bash
# Verify every contract in deployments/base-sepolia.json (+ .txs.json) on Sourcify (ADR 0005). Read-only towards the chain: no keys,
# no transactions. Creation inputs end with the builder-code suffix, so Sourcify can only match runtime code; the bare
# constructor args are recorded per creation by deploy-sepolia.ts. Pass another deployments file as $1 if needed
# (resolved from the caller's directory). FORGE overrides the forge binary, VERIFY_GAP_S the pause between contracts.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dep="$(realpath "${1:-$here/../../deployments/base-sepolia.json}")"
cd "$here/../../contracts"
[ -d "$HOME/.foundry/bin" ] && PATH="$HOME/.foundry/bin:$PATH"
forge="${FORGE:-forge}"
chain=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["chainId"])' "$dep")
# Transactions sit in the file itself (anvil rehearsal) or in its sibling <name>.txs.json (deployments/, addresses only).
python3 -c '
import json,os,sys
d=json.load(open(sys.argv[1]))
if "txs" not in d: d=json.load(open(os.path.splitext(sys.argv[1])[0]+".txs.json"))
for t in d["txs"]:
    if t.get("address"): print(t["address"], t["contract"], t["ctorArgs"])' "$dep" |
while read -r addr name args; do
  echo "== $name $addr"
  "$forge" verify-contract "$addr" "src/${name/Mock*/mocks\/$name}.sol:$name" --chain "$chain" --verifier sourcify \
    --constructor-args "$args" --watch 2>&1 | tail -3
  sleep "${VERIFY_GAP_S:-1}"
done
