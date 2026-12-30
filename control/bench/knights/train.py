"""Three concurrent online learners. One checkpoint lineage per arm."""

import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from world import run

ARMS = ["independent", "collective", "assisted"]


def train(root, arm):
    d = root / arm
    model = None
    for i in range(2):
        seed = 736100 + i
        # Separate disposable accounts. The collective pools two equally sized
        # streams in alternating blocks. Each new player starts with fresh memory.
        blocks = [("solo", seed, 1800, 8, (2654, 3300))]
        if arm == "collective":
            blocks = [
                ("A", seed, 900, 8, (2654, 3300)),
                ("B", seed + 100, 900, 8, (2654, 3300)),
            ]
        if arm == "assisted":
            blocks.append(("extra", seed + 200, 900, 3, (2656, 3283)))
        for label, s, ticks, food, tile in blocks:
            out = d / f"{i}-{label}"
            run(out, s, ticks, "train", model, food, tile)
            model = out / "model.json"
    (d / "final.json").write_bytes(model.read_bytes())


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    root.mkdir(parents=True, exist_ok=False)
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(lambda arm: train(root, arm), ARMS))
