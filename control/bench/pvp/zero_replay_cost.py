"""Time only the ridge fit and threshold on preloaded arrays, in randomized order."""

import json
import random
import time

import numpy as np

import zero_replay as study


def measure(base=study.BASE, repeats=100):
    (x, y, seeds), _ = study.replay_examples(base)
    groups = study.retained()
    fresh = x[np.isin(seeds, sorted(groups["prune"]))]
    inputs = {}
    for k, ids in groups.items():
        mask = np.isin(seeds, sorted(ids))
        inputs[k] = (x[mask], y[mask])
        weights, threshold = study.ridge(*inputs[k], fresh)
        gate = study.z.read(base / f"{k}.json")
        if gate["weights"] != weights.round(10).tolist() or gate["threshold"] != round(threshold, 10):
            raise ValueError("Different gate during timing")

    order = list(groups)
    rng = random.Random(23512)
    timings = {k: [] for k in groups}
    for _ in range(repeats):
        rng.shuffle(order)
        for k in order:
            start = time.perf_counter_ns()
            study.ridge(*inputs[k], fresh)
            timings[k].append(time.perf_counter_ns() - start)
    return {
        "repeats": repeats,
        "sizes": {k: {"rows": len(a), "arrayBytes": a.nbytes + b.nbytes} for k, (a, b) in inputs.items()},
        "sharedCalibrationBytes": fresh.nbytes,
        "medianMs": {k: round(float(np.median(v)) / 1e6, 5) for k, v in timings.items()},
        "fitNs": timings,
    }


if __name__ == "__main__":
    print(json.dumps(measure(), indent=2))
