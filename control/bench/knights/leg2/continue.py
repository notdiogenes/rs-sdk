"""Resume the district policies from fast search in disposable native worlds."""

import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from train import ARMS
from world import run


def train(arm):
    model = base / arm / "start.json"
    for _ in range(400):
        if model.is_file():
            break
        time.sleep(1)
    plan = [
        (812117, 1100, 1, (2654, 3300), 42, 3000),
        (812118, 1100, 4, (2655, 3286), 68, 6500),
    ]
    if arm == "collective":
        plan = [
            (812117, 550, 1, (2654, 3300), 42, 3000),
            (812119, 550, 0, (2655, 3286), 57, 7000),
            (812118, 550, 4, (2655, 3286), 68, 6500),
            (812120, 550, 2, (2654, 3300), 36, 1000),
        ]
    if arm == "assisted":
        plan.append((812121, 1100, 0, (2654, 3300), 53, 8500))
    for i, (seed, ticks, food, tile, hp, loot) in enumerate(plan):
        d = out / arm / str(i)
        if not (d / "result.json").exists():
            run(d, seed, ticks, "train", model, food, tile, hp, loot)
        model = d / "model.json"
    (out / arm / "final.json").write_bytes(model.read_bytes())


if __name__ == "__main__":
    base, out = map(Path, sys.argv[1:])
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(train, ARMS))
