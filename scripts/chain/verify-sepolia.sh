#!/usr/bin/env bash
# Verify every contract in deployments/base-sepolia.json on Sourcify (ADR 0005). Read-only towards the chain: no keys,
# no transactions. Creation inputs end with the builder-code suffix, so Sourcify can only match runtime code; the bare
# constructor args are recorded per creation by deploy-sepolia.ts. Pass another deployments file as $1 if needed.
set -euo pipefail
cd "$(dirname "$0")/../contracts"
[ -d "$HOME/.foundry/bin" ] && PATH="$HOME/.foundry/bin:$PATH"
dep="${1:-../deployments/base-sepolia.json}"
chain=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["chainId"])' "$dep")
python3 -c '
import json,sys
for t in json.load(open(sys.argv[1]))["txs"]:
    if t.get("address"): print(t["address"], t["contract"], t["ctorArgs"])' "$dep" |
while read -r addr name args; do
  echo "== $name $addr"
  forge verify-contract "$addr" "src/${name/Mock*/mocks\/$name}.sol:$name" --chain "$chain" --verifier sourcify \
    --constructor-args "$args" --watch 2>&1 | tail -3
  sleep 1
done
