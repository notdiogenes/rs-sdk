"""Independent paired evaluation of four fixed sets of five actors against Timed v12."""

import argparse
import gzip
import json
from collections import defaultdict
from itertools import combinations, product
from pathlib import Path

import numpy as np
import zero_stage_referee as stage
from zero_stage_referee import N, bt, common, ix, read, ref

BASE = stage.BASE.parent / "zero-prayer"
STAGES = ("long", "plain", "drill", "prayer")
DESIGN = [bt.blocks(3_650_000_000 + b * 500, 32) for b in range(2)]
DRAWS = 5000


def seeds(design):
    return {s for group in design for _, first, n in group for s in range(first, first + n)}


def check_split(design):
    held = seeds(design)
    used = {s for name in stage.HOLDOUTS for s in seeds(stage.blocks(name))}
    used.update(seed for _, _, seed, _, _ in ref.fixtures())
    used.update(row["seed"] for row in read(ref.BASE / "validation.json.gz"))
    used.update(row["seed"] for run in read(ref.BASE / "training.json.gz") for row in run["rows"])
    used.update(
        row["seed"]
        for run in read(stage.BASE / "extensions.json.gz")
        for chunk in run
        for row in chunk["rows"]
    )
    bench = read(ref.BASE / "throughput.json")
    for trial in [bench["single"], *bench["parallel"]]:
        used.update(range(trial["first"], trial["first"] + trial["count"] // 2))
    if len(held) != 256 or held & used or any(3_950_000_000 <= s < 3_951_000_000 for s in held):
        raise ValueError("Duplicate or previously used holdout seeds")
    return held


def check_training(records, replicas, hashes, held):
    if set(records) != set(STAGES[1:]) or len(replicas) != N:
        raise ValueError("Incomplete continuation evidence")
    for i, rec in enumerate(replicas):
        if rec["init"] != 45000 + i or any(rec[s] != hashes[f"{s}{i}"] for s in STAGES):
            raise ValueError("Unexpected initialization, weight or replica order")
        for name in STAGES[1:]:
            if len(records[name]) != N or len(records[name][i]) != 3:
                raise ValueError("Expected three chunks for each continuation")
            chunks = records[name][i]
            for j, chunk in enumerate(chunks):
                first = 3_900_002_304 + 1_000_000 * i + j * 384
                if any(row["seed"] in held for row in chunk["rows"]):
                    raise ValueError("Holdout overlaps training")
                if (
                    chunk["init"] != rec["init"]
                    or chunk["count"] != 768
                    or chunk["first"] != first
                    or len(chunk["rows"]) != 768
                    or any(row["seed"] != first + k // 2 for k, row in enumerate(chunk["rows"]))
                ):
                    raise ValueError("Unexpected continuation seeds")
            if chunks[-1]["checkpoint"] != rec[name]:
                raise ValueError("Final checkpoint disagrees with training")


def freeze(base):
    models, hashes = stage.freeze(stage.BASE, ("long",))
    previous = read(stage.BASE / "referee" / "long" / "study.json")["weights"]
    if any(previous[k] != value for k, value in hashes.items()):
        raise ValueError("Long weights changed since previous Referee run")
    extra, checksums = stage.freeze(base, STAGES[1:])
    models.update(extra)
    hashes.update(checksums)
    if len(set(hashes.values())) != 1 + N * len(STAGES):
        raise ValueError("Duplicate weights")
    records = read(base / "extensions.json.gz")
    replicas = read(base / "training.json")["replicas"]
    check_training(records, replicas, hashes, check_split(DESIGN))
    parents = read(stage.BASE / "training.json")["replicas"]
    for i, rec in enumerate(replicas):
        if rec["initialState"] != parents[i]["finalState"]:
            raise ValueError("Changed starting state")
        for name in STAGES[1:]:
            chunks = records[name][i]
            branch = rec["branches"][name]
            encoded = json.dumps(chunks, sort_keys=True, separators=(",", ":")).encode()
            if ref.digest(encoded) != branch["extensions"] or chunks[-1]["state"] != branch["state"]:
                raise ValueError("Changed continuation receipts")
    return models, hashes


def protection(rows):
    """Return percentage-point differences in protection per incoming attack.

    For each stratum, sample seeds and carry all their counts into each draw.
    Recompute the ratio *after* summing, so a seed with one spell contributes
    one attempt regardless of how many spells came on the other seeds.
    """
    by_cell = defaultdict(dict)
    for r in rows:
        magic = (r["oppProtected"], r["oppCasts"])
        melee = (r["oppSheltered"], r["oppMelee"])
        if any(not 0 <= hit <= total for hit, total in (magic, melee)):
            raise ValueError("Invalid incoming attack counts")
        if r["arm"] != "mirror":
            name, i = r["arm"][:-1], int(r["arm"][-1])
            group = by_cell[r["cell"], r["block"]]
            if r["seed"] not in group:
                group[r["seed"]] = np.zeros((len(STAGES), N, 2, 2), dtype=np.int64)
            group[r["seed"]][STAGES.index(name), i] += (magic, melee)

    rng = np.random.default_rng(235)
    totals = np.zeros((DRAWS + 1, len(STAGES), N, 2, 2), dtype=np.int64)
    for _, group in sorted(by_cell.items()):
        counts = np.stack([group[k] for k in sorted(group)])
        n = len(counts)
        # First row is the observed data. Each subsequent row uses the
        # same bootstrap multiplicities across all strategies and styles.
        sample = rng.integers(n, size=(DRAWS, n)) + n * np.arange(DRAWS)[:, None]
        weights = np.bincount(sample.ravel(), minlength=DRAWS * n).reshape(DRAWS, n)
        totals[0] += counts.sum(axis=0)
        totals[1:] += (weights @ counts.reshape(n, -1)).reshape(totals[1:].shape)

    for replica in ("all", *range(N)):
        part = totals.sum(axis=2) if replica == "all" else totals[:, :, replica]
        if np.any(part[..., 1] == 0):
            raise ValueError("No incoming attacks for a protection estimate")
        rates = 100 * part[..., 0] / part[..., 1]
        for (a, b), (style, name) in product(
            combinations(range(len(STAGES)), 2), enumerate(("magic", "melee"))
        ):
            changes = rates[:, b, style] - rates[:, a, style]
            low, high = np.quantile(changes[1:], [0.025, 0.975])
            yield {
                "replica": replica,
                "candidate": STAGES[b],
                "reference": STAGES[a],
                "style": name,
                "baselineProtected": int(part[0, a, style, 0]),
                "baselineAttempts": int(part[0, a, style, 1]),
                "candidateProtected": int(part[0, b, style, 0]),
                "candidateAttempts": int(part[0, b, style, 1]),
                "baselinePct": round(float(rates[0, a, style]), 4),
                "candidatePct": round(float(rates[0, b, style]), 4),
                "changePP": round(float(changes[0]), 4),
                "low": round(float(low), 4),
                "high": round(float(high), 4),
            }


def tables(rows):
    scores, paired, changes = {}, [], []
    for pair in combinations(STAGES, 2):
        metrics, deltas = stage.tables(rows, pair)
        paired.extend(deltas)
        for row in metrics:
            key = tuple(row[k] for k in ("block", "cell", "stage", "replica"))
            if scores.setdefault(key, row) != row:
                raise ValueError("Inconsistent repeated score")
    for block, cell in product(("both", 0, 1), ("escape", "deathmatch", *ix.CELLS)):
        pool = [r for r in rows if r["cell"].startswith(cell) and (block == "both" or block == r["block"])]
        changes.extend(dict(block=block, cell=cell, **row) for row in protection(pool))
    return {"scores": list(scores.values()), "paired": paired, "protection": changes}


def report(folder=None, jobs=1, base=BASE):
    dest = base / "referee"
    models, hashes = freeze(base)
    if folder:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "frozen.json").write_text(json.dumps(hashes, indent=2) + "\n")
        rows = []
        for b, spec in enumerate(DESIGN):
            inputs = bt.batch(
                folder / str(b), "prayer", spec, lambda *args: stage.schedule(*args, models), jobs
            )
            part = ref.collect(*inputs, b)
            rows.extend(part)
            print(
                "Verified block",
                b,
                len(part),
                "starts",
                {s: sum(r["win"] for r in part if r["arm"].startswith(s)) for s in STAGES},
                flush=True,
            )
        if freeze(base)[1] != hashes:
            raise ValueError("Weights changed during evaluation")
    else:
        rows = common.read(dest)
    stage.check(rows, DESIGN, models)
    results = tables(rows)
    data = common.csv_bytes(rows)
    summary = {
        "safety": 50,
        "opponent": "timed",
        "stages": STAGES,
        "weights": hashes,
        "blocks": DESIGN,
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": len({r["seed"] for r in rows}),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "startsSHA256": ref.digest(data),
        "intervals": "Pointwise 95%, 5000 resamples of seeds within block, level and mode. Each seed keeps both seats and all five fixed replicas.",
        "normalized": "Equal mode weights, Deathmatch wins and Escape score / 1.8",
        "protection": "Incoming magic and melee. Each bootstrap draw pools protected and total attempts before computing rates. Changes are candidate minus reference in percentage points.",
    }
    write = bool(folder and not dest.exists())
    if write:
        dest.mkdir(parents=True)
        (dest / "starts.csv.gz").write_bytes(gzip.compress(data, mtime=0))
    elif gzip.decompress((dest / "starts.csv.gz").read_bytes()) != data:
        raise ValueError("Starts changed")
    for name, table in results.items():
        ix.write_or_check(dest / (name + ".csv"), common.csv_bytes(table), write)
    ix.write_or_check(dest / "study.json", (json.dumps(summary, indent=2) + "\n").encode(), write)
    for r in results["paired"]:
        if (
            r["block"] == "both"
            and r["replica"] == "all"
            and r["cell"] in ("escape", "deathmatch", "normalized")
        ):
            print(r, flush=True)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="Fresh scratch directory. Omit to verify the archive.")
    parser.add_argument("--models", type=Path, default=BASE, help="Prayer checkpoint directory")
    parser.add_argument("--jobs", type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    report(args.run.resolve() if args.run else None, args.jobs, args.models.resolve())
