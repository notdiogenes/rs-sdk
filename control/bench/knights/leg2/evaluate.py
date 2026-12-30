"""Fresh matched Referee trials, with frozen checkpoints and isolated saves."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from referee import ENTRIES, assess

NEW = [(159552120, 8, 2200), (266054220, 8, 2200), (872913337, 3, 3500)]


def trial(pair):
    arm, case = pair
    d = out / f"{arm}-{case[0]}"
    model = None if arm == "script" else root / arm / "final.json"
    row = assess(d, arm, case, model)
    (d / "checked.json").write_text(json.dumps(row))


if __name__ == "__main__":
    root, out = map(Path, sys.argv[1:3])
    arms = sys.argv[3:] or ENTRIES
    with ThreadPoolExecutor(2) as workers:
        list(workers.map(trial, [(arm, case) for case in NEW for arm in arms]))
