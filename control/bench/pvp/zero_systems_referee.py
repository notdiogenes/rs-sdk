"""Independent local comparison of frozen Project Zero continuations against Timed v12."""

import argparse
import gzip
import json
from collections import defaultdict
from itertools import product
from pathlib import Path

import numpy as np
import zero_prayer_referee as prior
import zero_stage_referee as stage
from zero_stage_referee import N, bt, common, ix, read, ref

BASE = stage.BASE.parent / "zero-systems"
CONTROLS = ("long", "plain")
ARMS = ("capacity", "diversity", "exploration", "credit")
STAGES = (*CONTROLS, *ARMS)
MODES = ("escape", "deathmatch")
DESIGN = [bt.blocks(3_660_000_000 + b * 500, 32) for b in range(2)]
DRAWS = 50_000
TAIL = 0.05 / (2 * len(ARMS) * len(MODES))


def check_split(design):
    # The earlier Referee excludes the pilot, the scaling panels, throughput,
    # and the reserved calibration range. Also exclude its own panel and data.
    held = prior.check_split(design)
    used = prior.seeds(prior.DESIGN)
    for runs in read(prior.BASE / "extensions.json.gz").values():
        used.update(row["seed"] for run in runs for chunk in run for row in chunk["rows"])
    if held & used or len(held) != sum(n for group in design for _, _, n in group):
        raise ValueError("Overlapping evaluation seeds")
    return held


def check_training(records, replicas, parents, hashes, held):
    if set(records) != set(ARMS) or len(replicas) != N or len(parents) != N:
        raise ValueError("Incomplete continuation evidence")
    for i, (rec, parent) in enumerate(zip(replicas, parents, strict=True)):
        if (
            rec["init"] != 45000 + i
            or rec["initialState"] != parent["finalState"]
            or any(rec[s] != hashes[f"{s}{i}"] for s in STAGES)
        ):
            raise ValueError("Changed starting state, weight or replica order")
        for name in ARMS:
            if len(records[name]) != N or len(records[name][i]) != 3:
                raise ValueError("Expected three chunks per continuation")
            chunks = records[name][i]
            branch = rec["branches"][name]
            encoded = json.dumps(chunks, sort_keys=True, separators=(",", ":")).encode()
            if ref.digest(encoded) != branch["extensions"] or chunks[-1]["state"] != branch["state"]:
                raise ValueError("Changed continuation receipts")
            for j, chunk in enumerate(chunks):
                first = 3_900_002_304 + 1_000_000 * i + j * 384
                if (
                    chunk["init"] != rec["init"]
                    or chunk["system"] != name
                    or chunk.get("prayer") is not None
                    or chunk["count"] != 768
                    or chunk["first"] != first
                    or len(chunk["rows"]) != 768
                    or any(
                        row["seed"] != first + k // 2 or row["seed"] in held
                        for k, row in enumerate(chunk["rows"])
                    )
                    or chunk["previous"] != (chunks[j - 1]["state"] if j else rec["initialState"])
                ):
                    raise ValueError("Wrong training sequence or holdout overlap")
            if chunks[-1]["checkpoint"] != rec[name]:
                raise ValueError("Evaluated model differs from final checkpoint")


def check_models(models):
    expected = {f"{s}{i}" for s, i in product(STAGES, range(N))}
    if set(models) != expected:
        raise ValueError("Incomplete model set")
    for name, model in models.items():
        # The evaluator receives policy weights only. No optimizer, temperature,
        # critic, archive, or training options are valid in an evaluation actor.
        version, width = ("zero-48", 48) if name.startswith("capacity") else ("zero-1", 24)
        size = (40 + width + 1) * width + 21 * (width + 1)
        if (
            set(model) != {"version", "weights"}
            or model["version"] != version
            or len(model["weights"]) != size
            or not all(-100 < w < 100 for w in model["weights"])
        ):
            raise ValueError(f"Wrong inference checkpoint for {name}")


def freeze(base):
    models, hashes = stage.freeze(stage.BASE, ("long",))
    plain, control_hashes = stage.freeze(prior.BASE, ("plain",))
    models.update(plain)
    hashes.update(control_hashes)
    fixed = read(prior.BASE / "referee" / "study.json")["weights"]
    if any(fixed[k] != v for k, v in hashes.items()):
        raise ValueError("Controls changed since the previous study")
    extra, checksums = stage.freeze(base, ARMS)
    models.update(extra)
    hashes.update(checksums)
    check_models(models)
    if len(set(hashes.values())) != 1 + N * len(STAGES):
        raise ValueError("Duplicate weights")
    check_training(
        read(base / "extensions.json.gz"),
        read(base / "training.json")["replicas"],
        read(stage.BASE / "training.json")["replicas"],
        hashes,
        check_split(DESIGN),
    )
    return models, hashes


def family(rows):
    """Eight two-sided Bonferroni intervals for paired score differences vs Plain."""
    names = ("plain", *ARMS)
    groups = defaultdict(dict)
    for r in rows:
        name = r["arm"][:-1]
        if name not in names:
            continue
        key = (r["cell"], r["block"])
        # One seed holds all five replicas in both seats, for every arm.
        values = groups[key].setdefault(r["seed"], np.full((len(names), N, 2), -1, dtype=np.int64))
        idx = (names.index(name), int(r["arm"][-1]), r["side"])
        if values[idx] != -1:
            raise ValueError("Duplicate member of a seed cluster")
        values[idx] = r["utility"]

    rng = np.random.default_rng(235)
    for mode in MODES:
        draws = np.zeros((DRAWS, len(ARMS)), dtype=np.int64)
        observed = np.zeros(len(ARMS), dtype=np.int64)
        seeds = 0
        for (cell, _), group in sorted(groups.items()):
            if not cell.startswith(mode):
                continue
            # Equal-sized strata by design. Keep integer utility units until
            # after resampling so rounded percentages never enter the estimate.
            samples = np.stack([group[s] for s in sorted(group)])
            if np.any(samples < 0):
                raise ValueError("Incomplete seed cluster")
            values = samples.sum(axis=(2, 3))
            deltas = values[:, 1:] - values[:, :1]
            observed += deltas.sum(axis=0)
            n = len(group)
            seeds += n
            for first in range(0, DRAWS, 1000):
                part = draws[first : first + 1000]
                indices = rng.integers(n, size=(len(part), n))
                part += deltas[indices].sum(axis=1)
        if not seeds:
            raise ValueError("Missing evaluation mode")
        starts = seeds * N * 2
        limits = np.quantile(draws / (5 * starts), [TAIL, 1 - TAIL], axis=0)
        for j, name in enumerate(ARMS):
            yield {
                "cell": mode,
                "candidate": name,
                "reference": "plain",
                "seeds": seeds,
                "startsPerStage": starts,
                "scoreChange": round(float(observed[j]) / (5 * starts), 7),
                "scoreLow": round(float(limits[0, j]), 7),
                "scoreHigh": round(float(limits[1, j]), 7),
            }


def tables(rows):
    scores, paired = {}, []
    for pair in (("long", "plain"), *product(CONTROLS, ARMS)):
        metrics, deltas = stage.tables(rows, pair)
        paired.extend(deltas)
        for row in metrics:
            key = tuple(row[k] for k in ("block", "cell", "stage", "replica"))
            if scores.setdefault(key, row) != row:
                raise ValueError("Inconsistent repeated score")
    estimates = {
        (r["cell"], r["candidate"]): r["scoreChange"]
        for r in paired
        if r["block"] == "both" and r["replica"] == "all" and r["reference"] == "plain"
    }
    adjusted = list(family(rows))
    if any(abs(estimates[r["cell"], r["candidate"]] - r["scoreChange"]) > 1e-5 for r in adjusted):
        raise ValueError("Family and pointwise estimates differ")
    return {"scores": list(scores.values()), "paired": paired, "family": adjusted}


def report(folder=None, jobs=1, base=BASE):
    dest = base / "referee"
    models, hashes = freeze(base)
    if folder:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "frozen.json").write_text(json.dumps(hashes, indent=2) + "\n")
        rows = []
        for b, spec in enumerate(DESIGN):
            inputs = bt.batch(
                folder / str(b), "systems", spec, lambda *args: stage.schedule(*args, models), jobs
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
        "family": {
            "quantity": "Score difference versus Plain for each arm and mode, all fixed replicas and both seats",
            "draws": DRAWS,
            "comparisons": len(MODES) * len(ARMS),
            "quantiles": [TAIL, 1 - TAIL],
            "method": "95% familywise Bonferroni percentile intervals. Resample seeds within each block and level independently for each mode.",
        },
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
    for r in results["family"]:
        print("family", r, flush=True)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, help="Fresh scratch directory. Omit to verify the archive.")
    parser.add_argument("--models", type=Path, default=BASE, help="Systems checkpoint directory")
    parser.add_argument("--jobs", type=int, default=1, choices=range(1, 9))
    args = parser.parse_args()
    report(args.run.resolve() if args.run else None, args.jobs, args.models.resolve())
