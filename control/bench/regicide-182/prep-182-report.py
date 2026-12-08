from pathlib import Path
import json
import subprocess
import sys

root = Path(__file__).resolve().parent
verification = json.loads(subprocess.check_output([sys.executable, root / "prep-182-verify.py", "g"], text=True))
counts = verification["counts"]
assert len(verification["runs"]) == 44, "The fixed cohort has not finished"
assert counts == {
    "funding": {"verified": 10, "expected-block": 2},
    "supplies": {"verified": 10},
    "packing": {"verified": 10},
    "cave-entry": {"verified": 10, "expected-block": 2},
}, counts

def evidence(run):
    if run["verdict"] == "expected-block":
        return run["expectedBlock"]
    proof = run["checkpoint"]
    if run["stage"] == "funding":
        prefix = "First pickpocket rejected, then " if run.get("fault") else ""
        return f"{prefix}{proof['coins']} coins observed at journal 2"
    if run["stage"] == "supplies":
        prefix = "First wool purchase rejected, then " if run.get("fault") else ""
        return f"{prefix}full kit verified at journal 2 with {proof['meals']} meals and {proof['doses']} antipoison doses"
    if run["stage"] == "packing":
        deposited = ", ".join(f"{item['count']} × {item['id']}" for item in proof["banked"]) or "zero deposits"
        prefix = "Inherited menu closed, " if run.get("menuAtHandoff") else ""
        return f"{prefix}{proof['freeSlots']} free slots, required kit retained, verified bank delta {deposited}"
    prefix = "Client paused for three seconds, then " if run.get("fault") else ""
    return f"{prefix}landed at (2494, 9716, 0) and reloaded the same stage-2 kit with {run['saved']['freeSlots']} free slots"

fixture_lines = []
for run in verification["runs"]:
    coord = run["fixture"]["position"]
    location = f"({coord['x']}, {coord['z']}, {coord['level']})"
    result = evidence(run)
    fixture_lines.append(f"| `{run['account']}` | {run['stage']} · {run['variant']} | `{location}` | "
                         f"{run['seed']} | `{run['saveSha256']}` | {result} |")

table = "\n".join([
    "| Local account | Fixture | Start | Seed | Initial save SHA-256 | Observed result |",
    "| --- | --- | --- | --- | --- | --- |",
    *fixture_lines,
])
print(json.dumps({"counts": counts, "attempts": len(verification["runs"]), "fixtures": table}))
