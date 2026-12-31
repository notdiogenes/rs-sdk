"""Independent comparison of the route-search winner with the unchanged hunter."""

import json, sys
from unittest.mock import patch
import v164_recheck as judge
from v164_recheck import OUT, BASE, b, seeds

NORMAL = (
    b.base.schedule(3800000000, 8, 22)[:-1]
    + b.base.schedule(3800010000, 8, 30)[:-1]
    + [("duel", "duel", 3800020000, 8), ("duel", "duel", 3800020008, 8)]
)
EXTRA = b.prev.prev.pursuit(3800030000, 32, 22) + b.prev.prev.pursuit(
    3800040000, 32, 30
)
PROBE = b.prev.prev.pursuit(3800050000, 8, 22) + [("duel", "duel", 3800060000, 8)]
DESIGN = NORMAL + EXTRA + PROBE
FOLDER = OUT / "routing"
original_check = judge.check


def check():
    _, kits = original_check()
    winner = b.parity.read(OUT / "selection.json")["search"]["ranked"][0]
    model = dict(BASE, wait=2)
    if b.parity.digest(model) != winner["policy"]:
        raise ValueError("Route-search winner changed")
    return [BASE, model], kits


def run(mode):
    if seeds(judge.DESIGN) & seeds(DESIGN):
        raise ValueError("Reused comparison seeds")
    with patch.multiple(
        judge,
        check=check,
        NORMAL=NORMAL,
        EXTRA=EXTRA,
        PROBE=PROBE,
        DESIGN=DESIGN,
        STAFF=seeds(PROBE),
        FOLDER=FOLDER,
    ):
        if mode == "run":
            judge.run()
        result = judge.report()
        result["hashes"]["control/bench/pvp/v164_routing.py"] = b.parity.sha(
            b.ROOT / "v164_routing.py"
        )
        result["model"] = dict(
            parent=b.parity.digest(BASE),
            wait=2,
            policy=b.parity.digest(dict(BASE, wait=2)),
        )
        checkpoint = FOLDER / "model.json"
        candidate = dict(
            schema="v16.4-window-recovery",
            parent=b.parity.digest(BASE),
            hunter=dict(BASE, wait=2),
        )
        if mode:
            checkpoint.write_text(
                json.dumps(candidate, indent=2, allow_nan=False) + "\n"
            )
        elif b.parity.read(checkpoint) != candidate:
            raise ValueError("Routing weights mismatch")
        result["hashes"][str(checkpoint.relative_to(b.parity.REPO))] = b.parity.sha(
            checkpoint
        )
        dest = FOLDER / "comparison.json"
        if mode:
            dest.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
        elif b.parity.read(dest) != result:
            raise ValueError("Report mismatch")
        print(result["comparison"]["pursuit"], result["passed"])


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["run"], ["report"]):
        raise SystemExit("run, report, or no args to verify")
    run(sys.argv[1] if sys.argv[1:] else None)
