"""Six frozen entries on matched local worlds, with no synthetic lag."""

import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from referee import assess

CASES = [(1203702517, 3, 4000), (1459807261, 8, 6000), (1594672309, 5, 14000)]
REPLAY = (1853294791, 5, 14000)
MODELS = {
    "script": None,
    "pending": HERE.parent / "leg3/results/pending.json",
    "interface": HERE.parent / "leg4/results/interface.json",
    "history": HERE.parent / "leg5/results/history.json",
    "spatial": HERE.parent / "leg6/results/spatial.json",
    "progress": HERE / "results/progress.json",
}


def benchmark(work, entries):
    if os.getenv("RS_KNIGHTS_CLOCK", "messages") not in ("snapshot", "messages"):
        raise ValueError("Unknown progress clock")

    def play(pair):
        name, case = pair
        d = work / f"{name}-{case[0]}"
        path = work / "final.json" if name == "progress" else MODELS[name]
        row = assess(d, name, case, path)
        (d / "checked.json").write_text(json.dumps(row))
        print("verified", d.name, flush=True)

    pairs = [(name, case) for case in reversed(CASES) for name in entries]
    if "progress" in entries:
        # One diagnostic world, excluded from the fresh-seed tables.
        pairs.append(("progress", REPLAY))
    # A single-entry run uses just one world at a time on memory-constrained hosts.
    with ThreadPoolExecutor(min(2, len(entries))) as pool:
        list(pool.map(play, pairs))


if __name__ == "__main__":
    benchmark(Path(sys.argv[1]), sys.argv[2:] or list(MODELS))
