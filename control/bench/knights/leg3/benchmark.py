"""Matched native trials, with no synthetic delay added to any competitor."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from referee import assess

CASES = [(1738002317, 8, 2200), (1573908201, 8, 2200), (1492673803, 3, 3500)]
OLD = HERE.parent / "leg2/results/independent.json"
ENTRIES = ["script", "independent", "pending"]


def run(work, arms):
    models = {"script": None, "independent": OLD, "pending": work / "final.json"}

    def trial(pair):
        arm, case = pair
        d = work / f"{arm}-{case[0]}"
        row = assess(d, arm, case, models[arm])
        (d / "checked.json").write_text(json.dumps(row))

    with ThreadPoolExecutor(2) as workers:
        list(workers.map(trial, [(arm, case) for case in CASES for arm in arms]))


if __name__ == "__main__":
    run(Path(sys.argv[1]), sys.argv[2:] or ENTRIES)
