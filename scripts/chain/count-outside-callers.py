#!/usr/bin/env python3
"""Counts unique checkpoint() callers on the ShareTwap contracts (Base Sepolia), project wallets left out.

Same rule as countCallers() in apps/web/src/chain.ts: successful transactions TO each ShareTwap whose
Blockscout method is "checkpoint", grouped by sender; the wallets in config/sharefeed.json
sepoliaDemo.projectWallets are counted separately and never as usage.

Writes evidence/traction-base-sepolia.json with the Base Sepolia block number read just before counting.
Public hosts only, one request per 400 ms (AGENTS-NOTES red line); HTTP 429/403 = stop.
Usage: python3 scripts/chain/count-outside-callers.py [--out evidence/traction-base-sepolia.json]
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((ROOT / "config/sharefeed.json").read_text())
DEP = json.loads((ROOT / "deployments/base-sepolia.json").read_text())
GAP_S = 0.4
_last = 0.0


def _get(url: str, body: bytes | None = None) -> dict:
    global _last
    wait = _last + GAP_S - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _last = time.monotonic()
    req = urllib.request.Request(url, data=body, headers={"content-type": "application/json", "user-agent": "sharefeed-count/1"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read())


def main() -> int:
    out = ROOT / (sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "evidence/traction-base-sepolia.json")
    rpc = CFG["rpc"]["baseSepolia"]["primary"]
    block = int(_get(rpc, json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_blockNumber", "params": []}).encode())["result"], 16)
    api = CFG["web"]["blockscoutApi"]
    project = {w["address"].lower() for w in CFG["sepoliaDemo"]["projectWallets"]}
    callers: dict[str, int] = {}
    for name, c in DEP["contracts"].items():
        url = f"{api}/addresses/{c['twap']}/transactions?filter=to"
        for _ in range(CFG["web"]["countMaxPages"]):
            body = _get(url)
            for tx in body.get("items") or []:
                frm = ((tx.get("from") or {}).get("hash") or "").lower()
                if not frm or tx.get("method") != "checkpoint" or (tx.get("status") and tx["status"] != "ok"):
                    continue
                callers[frm] = callers.get(frm, 0) + 1
            nxt = body.get("next_page_params")
            if not nxt:
                break
            url = f"{api}/addresses/{c['twap']}/transactions?" + urllib.parse.urlencode({"filter": "to", **{k: str(v) for k, v in nxt.items()}})
    outside = sorted(a for a in callers if a not in project)
    rec = {
        "$comment": "Written by scripts/chain/count-outside-callers.py. Unique successful checkpoint() callers on the three ShareTwap contracts; project wallets (config/sharefeed.json sepoliaDemo.projectWallets) are project work, never usage.",
        "measuredAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "chainId": DEP["chainId"],
        "block": block,
        "outsideCallers": len(outside),
        "outsideCallerAddresses": outside,
        "projectCallers": sum(1 for a in callers if a in project),
        "projectCheckpointTxs": sum(n for a, n in callers.items() if a in project),
        "outsideCheckpointTxs": sum(n for a, n in callers.items() if a not in project),
    }
    out.write_text(json.dumps(rec, indent=2) + "\n")
    print(json.dumps(rec))
    return 0


if __name__ == "__main__":
    sys.exit(main())
