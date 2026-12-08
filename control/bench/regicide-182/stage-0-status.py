from collections import Counter
from pathlib import Path
import json
import sys
import time

from bench_common import output

root = output
stage = sys.argv[2] if len(sys.argv) > 2 else "0"
directory = root/f"stage-{stage}-182-{sys.argv[1]}"
prefix = "[rs-activity-audit] "
counts = Counter()
active = {}
results = {}
for folder in sorted(directory.glob("*")):
    receipt = folder/"result.json"
    case = folder.name
    if receipt.exists():
        row = json.loads(receipt.read_text())
        counts[row["verdict"]] += 1
        results[case] = row.get("reason", row["verdict"])
        continue
    candidates = sorted(folder.glob("*controller.log"), key=lambda item:item.stat().st_mtime)
    if not candidates:
        active[case] = "attaching"
        continue
    last = candidates[-1]
    state = {}
    fault = None
    for line in last.read_text().splitlines():
        if line.startswith(prefix):
            line = line[len(prefix):]
        if line.startswith("{") and line.endswith("}"):
            try:
                value = json.loads(line)
            except json.JSONDecodeError:
                continue
            if value.get("name")=="game-snapshot":
                state["tick"] = value["tick"]
            if value.get("name")=="regicide-state-recovered":
                state["recoveries"] = state.get("recoveries",0)+1
            if value.get("phase")=="boundary":
                state["tick"] = value.get("tick")
                state["boundary"] = value.get("source")
            if value.get("phase")=="fault-applied":
                state["fault"] = value.get("fault")
    state["logAgeSeconds"] = round(time.time()-last.stat().st_mtime)
    if (folder/"reload-lite.log").exists():
        state["reloading"] = True
    active[case] = state
print(json.dumps({"counts":counts,"active":active,"results":results}))
