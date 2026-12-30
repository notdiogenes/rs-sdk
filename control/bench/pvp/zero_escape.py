"""Combine independently verified historical and Arena decisions without tuning either actor."""

import argparse
import csv
import json
from pathlib import Path

import zero_escape_history as history
import zero_escape_referee as referee
from zero_escape_history import CANDIDATES, ix, z


def decide(arena, historical, intervals):
    if historical["actors"] != {a: arena["actors"][a] for a in CANDIDATES} or arena["deathmatch"] != z.digest(
        z.TIMED["deathmatch"]
    ):
        raise ValueError("Qualification controller mismatch")
    qualified = []
    failures = {}
    for name in CANDIDATES:
        ar = arena["decisions"][name]
        hist = historical["decisions"][name]
        missing = [f"arena/{k}" for k in ("majority", "improved", "noTimeout") if not ar[k]]
        missing.extend(
            f"{cell}/{k}" for cell in history.CELLS for k, v in hist["cells"][cell].items() if not v
        )
        if (not missing) != (ar["passed"] and hist["passed"]):
            raise ValueError("Inconsistent gate reports")
        if missing:
            failures[name] = missing
        else:
            qualified.append(name)
    comparisons = [r for r in intervals if (r["candidate"], r["reference"]) == CANDIDATES]
    if len(comparisons) != 3 or {r["panel"] for r in comparisons} != {"all", "distinct", "duel"}:
        raise ValueError("Missing adjusted comparison")
    leader = None
    if "red" in qualified and all(float(r["low"]) > 0 for r in comparisons):
        leader = "red"
    if "blue" in qualified and all(float(r["high"]) < 0 for r in comparisons):
        leader = "blue"
    return {
        "escapeQualified": qualified,
        "clearLeader": leader,
        "failedChecks": failures,
        "deathmatch": "Timed v12",
        "deathmatchSHA256": arena["deathmatch"],
        "actors": arena["actors"],
        "plan": "https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8229270843",
        **{k: arena[k] + historical[k] for k in ("starts", "seeds", "ticks", "timeouts")},
    }


def verify(base=referee.BASE, write=False):
    arena = referee.report(base)
    historical = referee.audit_history(base)
    if referee.seeds(referee.DESIGN) & history.audit():
        raise ValueError("Qualification seed overlap")
    with (base / "arena/family.csv").open() as stream:
        result = decide(arena, historical, list(csv.DictReader(stream)))
    target = base / "qualification.json"
    ix.write_or_check(target, (json.dumps(result, indent=2) + "\n").encode(), write and not target.exists())
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=referee.BASE)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    print(verify(args.output, args.write))
