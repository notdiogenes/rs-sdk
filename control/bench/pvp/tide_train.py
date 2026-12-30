"""Cross-entropy policy search with paired opponents and terminal rewards only."""

import argparse
import gzip
import hashlib
import itertools
import json
from pathlib import Path

import numpy as np

from tide_study import (
    BASE,
    CONTEXTS,
    DIM,
    RIVALS,
    f,
    schedule,
    stratum,
)
from tide_study import score as evaluate

SEED = 58163
N = 8
GENERATIONS = 6


def panel(root, stage, start, count, models, jobs, rivals):
    # Interleave all contexts within one batch, with nonoverlapping seed ranges.
    design = f.bt.blocks(start, count)
    keys = {}

    def make(cell, first, n):
        result = []
        for i, context in enumerate(CONTEXTS):
            s = first + 100 * i
            games, nets = schedule(cell, s, n, models, context, rivals)
            for j in range(s, s + n):
                keys[j] = (context, cell)
            result.extend(games)
        return result, nets

    # Bound retained replay memory independently of worker count.
    parts = [f.bt.batch(root / stage, stage, [block], make, jobs) for block in design]
    games = list(itertools.chain.from_iterable(g for _, g in parts))

    def raw():
        for path, _ in parts:
            with gzip.open(path) as src:
                yield from map(json.loads, src)

    rows = []
    for g, r in zip(games, raw(), strict=True):
        arm = r["arm"]
        s = r["side"]
        ctx, cell = keys[r["seed"]]
        if (arm, s, r["rival"], r["seed"]) != (
            g["candidate"],
            g["side"],
            g["rival"],
            g["seed"],
        ):
            raise ValueError("Fixture mismatch")
        stats = r["sample"]["full"]
        if stats["targetErrors"] or (
            ctx == "browser"
            and (stats["skull"] or 0 <= stats["first"] < stats["contact"])
        ):
            raise ValueError("Action outside contact")
        escape = cell.startswith("escape")
        win, survived, away, score = evaluate(r, escape, g["safety"])
        frames = r["sample"]["frames"]
        gap = sum(
            1
            for _ in itertools.takewhile(
                lambda xy: max(abs(xy[0] - xy[2]), abs(xy[1] - xy[3])) >= 12,
                reversed(frames),
            )
        )
        if r["outcome"] == "logout" and (not escape or gap < 11 or not r["rolls"]):
            raise ValueError("Missing evidence for logout")
        rows.append(
            {
                "arm": arm,
                "seed": r["seed"],
                "side": s,
                "context": ctx,
                "cell": cell,
                "rival": r["rival"],
                "ancient": g["mixed"]["defender"]["ancient"],
                "win": win,
                "survived": survived,
                "disengaged": away,
                "stratum": stratum(r["seed"]) if ctx != "anchor" else "original",
                "walk": stats["walk"],
                "pray": stats["pray"],
                "eat": stats["eat"],
                "z": frames[-1][1],
                "rivalZ": frames[-1][3],
                "separatedTicks": gap,
                "score": score,
                "outcome": r["outcome"],
                "ticks": r["ticks"],
                "casts": stats["cast"],
                "attacks": stats["attack"],
            }
        )
    expected = count * len(models) * len(CONTEXTS) * len(rivals) * 8
    if len(rows) != expected:
        raise ValueError("Incomplete training panel")
    (BASE / f"{stage}.json.gz").write_bytes(
        gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0)
    )
    scores = {
        a: round(
            sum(r["score"] for r in rows if r["arm"] == a) / (expected // len(models)),
            8,
        )
        for a in models
    }
    print(
        stage,
        len(rows),
        scores,
        "verified",
        sum(r["disengaged"] for r in rows),
        flush=True,
    )
    return {
        "start": start,
        "perCell": count,
        "rivals": rivals,
        "fights": len(rows),
        "scores": scores,
        "models": models,
    }


def train(root, jobs):
    BASE.mkdir(exist_ok=True)
    rng = np.random.default_rng(SEED)
    mean = np.zeros(DIM)
    std = np.ones(DIM)
    trace = []
    finalists = {}
    for i in range(GENERATIONS):
        delta = rng.normal(size=(N // 2, DIM)) * std
        pool = np.vstack([mean + delta, mean - delta])
        models = {f"p{j}": {"weights": w.tolist()} for j, w in enumerate(pool)}
        gen = panel(
            root, f"g{i}", 3_900_000_000 + i * 10000, 8, models, jobs, [RIVALS[i % 2]]
        )
        trace.append(gen)
        order = sorted(models, key=gen["scores"].get, reverse=True)
        elite = np.array([models[k]["weights"] for k in order[:3]])
        mean = 0.25 * mean + 0.75 * elite.mean(axis=0)
        std = np.maximum(0.25, 0.5 * std + 0.5 * elite.std(axis=0))
        if i % 2:
            finalists[f"gen{i}"] = models[order[0]]
        (BASE / "training.json").write_text(json.dumps(trace, indent=2) + "\n")
    finalists["mean"] = {"weights": mean.tolist()}
    validation = panel(root, "validation", 3_910_000_000, 8, finalists, jobs, RIVALS)
    winner = max(finalists, key=validation["scores"].get)
    (BASE / "validation.json").write_text(json.dumps(validation, indent=2) + "\n")
    backbone = BASE.parent / "ice-pursuit-v13-model.json"
    model = dict(
        schema="tide-v1",
        baseSHA256=hashlib.sha256(backbone.read_bytes()).hexdigest(),
        selected=winner,
        **finalists[winner],
    )
    (BASE / "model.json").write_text(json.dumps(model, indent=2) + "\n")
    print("Frozen", winner, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scratch", type=Path)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    train(args.scratch, args.jobs)
