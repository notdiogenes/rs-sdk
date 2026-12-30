"""Antithetic evolution strategy. Only terminal utility enters the update."""

import argparse
import gzip
import json
from pathlib import Path
import numpy as np
from v15_train import OUT, SIZE, START, evaluate, summarize


def refine(folder, jobs):
    ledger = json.loads((OUT / "training.json").read_text())
    if "refinement" in ledger:
        raise ValueError("Run v15_train.py for a fresh first phase")
    with gzip.open(OUT / "training.jsonl.gz") as f:
        receipts = list(map(json.loads, f))
    last = ledger["stages"][-1]
    initial = last["population"][last["best"]]
    centers = [initial]
    center = np.array(initial)
    rng = np.random.default_rng(151502)
    stages = []
    for i in range(4):
        if i < 3:
            noise = rng.normal(size=(5, SIZE))
            pool = [
                (center + (0.65 * 0.8**i) * (-1 if j % 2 else 1) * noise[j // 2])
                .round(6)
                .tolist()
                for j in range(10)
            ]
        else:
            pool = centers
        arms = {f"e{i}p{j}": v for j, v in enumerate(pool)}
        seeds, rows = evaluate(
            folder / f"e{i}",
            START + 10000 * (11 + i),
            arms,
            4 if i < 3 else 8,
            jobs,
            duels=2 if i < 3 else 8,
        )
        if set(seeds).intersection(ledger["seeds"]):
            raise ValueError("Repeated opening")
        receipts.extend(rows)
        ledger["seeds"].extend(seeds)
        stats = {k: summarize([r for r in rows if r["arm"] == k]) for k in arms}
        # The original random initializer is a comparison control only.
        best = max(list(arms)[int(i == 3) :], key=lambda k: stats[k]["fitness"])
        stage = dict(population=arms, best=best, stats=stats)
        if i < 3:
            fitness = np.array([s["fitness"] for s in stats.values()])
            d = fitness[::2] - fitness[1::2]
            center = (
                center + 0.32 * (d @ noise) / max(np.linalg.norm(d), 1e-12)
            ).round(6)
            stage["updated"] = center.tolist()
            centers.append(stage["updated"])
        stages.append(stage)
        (folder / f"e{i}/stage.json").write_text(json.dumps(stage))
        print(i, best, stats[best], flush=True)
    ledger.update(starts=len(receipts), refinement=stages)
    (OUT / "training.json").write_text(json.dumps(ledger, indent=2) + "\n")
    (OUT / "training.jsonl.gz").write_bytes(
        gzip.compress("".join(json.dumps(r) + "\n" for r in receipts).encode(), mtime=0)
    )
    (OUT / "model.json").write_text(
        json.dumps(dict(schema="v15-independent-v1", weights=arms[best]), indent=2)
        + "\n"
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--jobs", type=int, default=2)
    a = p.parse_args()
    refine(a.folder, a.jobs)
