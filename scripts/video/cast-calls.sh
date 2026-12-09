#!/usr/bin/env bash
# Records the real Base Sepolia `cast call`s shown in the demo video (P7) to a JSON file. Read only: eth_call, no key.
# Calls and RPC come from config/video.json. One request every 400 ms at most (public RPC rule).
# Usage: bash scripts/video/cast-calls.sh <out.json>
set -euo pipefail
out=${1:?usage: cast-calls.sh <out.json>}
cast=${CAST:-$(command -v cast || echo "$HOME/.foundry/bin/cast")}
cfg="$(dirname "$0")/../../config/video.json"
rpc=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["rpc"])' "$cfg")
block=$("$cast" block-number --rpc-url "$rpc"); sleep 0.4
tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT
python3 -I -c 'import json,sys; [print(c["address"], c["sig"], c["label"], sep="\t") for c in json.load(open(sys.argv[1]))["castCalls"]]' "$cfg" |
while IFS=$'\t' read -r addr sig label; do
  res=$("$cast" call "$addr" "$sig" --block "$block" --rpc-url "$rpc")
  python3 -I -c 'import json,sys; print(json.dumps({"label":sys.argv[1],"address":sys.argv[2],"sig":sys.argv[3],"output":sys.argv[4]}))' \
    "$label" "$addr" "$sig" "$res" >>"$tmp"
  sleep 0.4
done
python3 -I -c '
import json,sys,time
calls=[json.loads(l) for l in open(sys.argv[1])]
json.dump({"network":"base-sepolia","chainId":84532,"rpc":sys.argv[2],"block":int(sys.argv[3]),"readAt":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"calls":calls},open(sys.argv[4],"w"),indent=2)
' "$tmp" "$rpc" "$block" "$out"
echo "$out: ${block} block, $(wc -l <"$tmp") calls"
