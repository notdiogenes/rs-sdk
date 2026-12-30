"""Four frozen entries on matched local worlds, with no synthetic lag."""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from referee import assess

CASES = [(1814302769, 8, 2200), (1842559129, 3, 3500), (1935206043, 8, 5000)]
MODELS = {
    "script": None,
    "independent": HERE.parent / "leg2/results/independent.json",
    "pending": HERE.parent / "leg3/results/pending.json",
    "interface": HERE / "results/interface.json",
}


def benchmark(work, entries):
    def play(pair):
        name, case = pair
        d = work / f"{name}-{case[0]}"
        path = work / "final.json" if name == "interface" else MODELS[name]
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
