"""Four frozen entries on matched local worlds, with no synthetic lag."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from referee import assess

CASES = [(1965301087, 3, 3500), (1978391243, 8, 6500), (2013468857, 8, 10000)]
MODELS = {
    "script": None,
    "pending": HERE.parent / "leg3/results/pending.json",
    "interface": HERE.parent / "leg4/results/interface.json",
    "history": HERE / "results/history.json",
}


def benchmark(work, entries):
    def play(pair):
        name, case = pair
        d = work / f"{name}-{case[0]}"
        path = work / "final.json" if name == "history" else MODELS[name]
        row = assess(d, name, case, path)
        (d / "checked.json").write_text(json.dumps(row))
        print("verified", d.name, flush=True)

    with ThreadPoolExecutor(2) as pool:
        list(
            pool.map(
                play, [(name, case) for case in reversed(CASES) for name in entries]
            )
        )


if __name__ == "__main__":
    benchmark(Path(sys.argv[1]), sys.argv[2:] or list(MODELS))
