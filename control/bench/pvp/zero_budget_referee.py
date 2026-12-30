"""Independent paired comparison of three Plain self-play budgets vs Timed v12."""

import argparse
import gzip
import json
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

import numpy as np
import zero_stage_referee as stage
import zero_systems_referee as systems
from zero_stage_referee import N, bt, common, ix, read, ref

BASE = stage.BASE.parent / "zero-budget"
STAGES = ("plain", "double", "quadruple")
MODES = ("escape", "deathmatch")
DESIGN = [bt.blocks(3_670_000_000 + b * 500, 32) for b in range(2)]
PAIRS = tuple(combinations(STAGES, 2))
DRAWS = 50_000
# Mode scores and combined win rate for each of three budget contrasts.
COMPARISONS = (len(MODES) + 1) * len(PAIRS)
TAIL = 0.05 / (2 * COMPARISONS)


@dataclass(frozen=True)
class Study:
    """A prespecified panel. Pairs are ordered (reference, candidate)."""

    design: list
    stages: tuple[str, ...]
    pairs: tuple[tuple[str, str], ...]
    quantity: str
    check_split: Callable
    freeze_stage: Callable
    freeze: Callable

    @property
    def comparisons(self):
        return (len(MODES) + 1) * len(self.pairs)

    @property
    def tail(self):
        return 0.05 / (2 * self.comparisons)


def plan():
    return Study(
        DESIGN,
        STAGES,
        PAIRS,
        "Two mode scores and combined win rate in percentage points, all budget pairs.",
        check_split,
        freeze_stage,
        freeze,
    )


def check_split(design):
    held = systems.check_split(design)
    used = systems.prior.seeds(systems.DESIGN)
    for runs in read(systems.BASE / "extensions.json.gz").values():
        used.update(row["seed"] for run in runs for chunk in run for row in chunk["rows"])
    if held & used or any(3_900_000_000 <= seed < 3_951_000_000 for seed in held):
        raise ValueError("Budget holdout overlaps a previous panel or training")
    return held


def freeze_stage(name, base):
    if name not in STAGES:
        raise ValueError("Unknown training budget")
    source = systems.prior.BASE if name == "plain" else base
    models, hashes = stage.freeze(source, (name,))
    for net in models.values():
        if (
            set(net) != {"version", "weights"}
            or net["version"] != "zero-1"
            or len(net["weights"]) != 2085
            or not all(-100 < w < 100 for w in net["weights"])
        ):
            raise ValueError("Expected a frozen 24-unit policy")
    if name == "plain":
        original = read(systems.BASE / "referee" / "study.json")["weights"]
        if any(original[k] != v for k, v in hashes.items()):
            raise ValueError("Plain control or v12 changed")
    return models, hashes


def check_manifest(replicas, hashes):
    if (
        len(replicas) != N
        or len(set(hashes.values())) != 1 + len(STAGES) * N
        or any(
            r["init"] != 45000 + i or any(r[name] != hashes[f"{name}{i}"] for name in STAGES)
            for i, r in enumerate(replicas)
        )
    ):
        raise ValueError("Changed or duplicated weights or replica order")


def freeze(base):
    # Use the independent game ledger for scoring. Consult the trainer only
    # to verify the complete checkpoint lineage once all budgets have finished.
    import zero_budget

    check_split(DESIGN)
    models, hashes = {}, {}
    for name in STAGES:
        actors, values = freeze_stage(name, base)
        models.update(actors)
        hashes.update(values)
    check_manifest(zero_budget.verify(base)["replicas"], hashes)
    return models, hashes


def ordered(pieces, models, design=DESIGN):
    # Simulate the v12 mirror exactly once per seed and seat, alongside Plain.
    # Other budgets may finish later. Join by the complete fixture identity.
    indexed = {}
    for part in pieces:
        for r in part:
            k = tuple(r[key] for key in ("block", "cell", "seed", "arm", "side"))
            if k in indexed:
                raise ValueError("Repeated start")
            indexed[k] = r
    try:
        rows = [indexed.pop(k) for k in stage.fixtures(design, models)]
    except KeyError as error:
        raise ValueError("Missing start") from error
    if indexed:
        raise ValueError("Unexpected start")
    stage.check(rows, design, models)
    return rows


def schedule(name, models, cell, first, count):
    games, nets = stage.schedule(cell, first, count, models)
    if name != "plain":
        games = [g for g in games if g["candidate"] != "mirror"]
    return games, nets


def seal(path, data):
    if path.exists():
        ix.write_or_check(path, data, False)
    else:
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(path)


def simulate(folder, jobs, base, name, study=None):
    study = study or plan()
    study.check_split(study.design)
    models, hashes = study.freeze_stage(name, base)
    path = folder / name
    path.mkdir(parents=True, exist_ok=True)
    mirrors = [] if name == "plain" else [r for r in common.read(folder / "plain") if r["arm"] == "mirror"]
    seal(path / "frozen.json", (json.dumps(hashes, indent=2) + "\n").encode())
    receipt, archive = path / "starts.sha256", path / "starts.csv.gz"
    if not (archive.exists() and receipt.exists()):
        # bt.batch checks an existing schedule and reuses completed pieces.
        # Seal only after both blocks, the actors and the schedule verify.
        rows = []
        for b, spec in enumerate(study.design):
            args = bt.batch(path / str(b), name, spec, lambda *args: schedule(name, models, *args), jobs)
            rows.extend(ref.collect(*args, b))
        if study.freeze_stage(name, base)[1] != hashes:
            raise ValueError("Actor changed during evaluation")
        ordered([mirrors, rows], models, study.design)
        data = common.csv_bytes(rows)
        seal(archive, gzip.compress(data, mtime=0))
        seal(receipt, ref.digest(data).encode())
    rows = common.read(path)
    ordered([mirrors, rows], models, study.design)
    seal(receipt, ref.digest(common.csv_bytes(rows)).encode())
    print(name, len(rows), "starts", sum(r["ticks"] for r in rows), "ticks", flush=True)


def family(rows, study=None):
    """Bonferroni intervals for both mode scores and combined win percentage."""
    study = study or plan()
    stages = study.stages
    groups = defaultdict(dict)
    for r in rows:
        if r["arm"] == "mirror":
            continue
        name = r["arm"][:-1]
        key = (r["cell"], r["block"])
        # Preserve every replica and seat for both utility and wins.
        item = groups[key].setdefault(r["seed"], np.full((len(stages), N, 2, 2), -1, dtype=np.int64))
        pos = (stages.index(name), int(r["arm"][-1]), r["side"])
        if item[pos][0] != -1:
            raise ValueError("Duplicate member of a seed cluster")
        item[pos] = (r["utility"], r["win"])
    rng = np.random.default_rng(235)
    # The first row is the observed total. Subsequent rows use paired draws
    # from each block and level. The pooled win rate uses those same draws.
    wins = np.zeros((DRAWS + 1, len(stages)), dtype=np.int64)
    total = 0

    def estimates(cell, metric, counts, n, scale):
        starts = n * N * 2
        for reference, candidate in study.pairs:
            a, b = stages.index(reference), stages.index(candidate)
            delta = (counts[:, b] - counts[:, a]) * scale / starts
            low, high = np.quantile(delta[1:], [study.tail, 1 - study.tail])
            yield {
                "cell": cell,
                "metric": metric,
                "candidate": candidate,
                "reference": reference,
                "seeds": n,
                "startsPerStage": starts,
                "change": round(float(delta[0]), 7),
                "low": round(float(low), 7),
                "high": round(float(high), 7),
            }

    for mode in MODES:
        sums = np.zeros((DRAWS + 1, len(stages), 2), dtype=np.int64)
        seeds = 0
        for (cell, _), group in sorted(groups.items()):
            if not cell.startswith(mode):
                continue
            sample = np.stack([group[k] for k in sorted(group)])
            if np.any(sample < 0):
                raise ValueError("Incomplete seed cluster")
            counts = sample.sum(axis=(2, 3))
            n = len(counts)
            sums[0] += counts.sum(axis=0)
            for start in range(1, DRAWS + 1, 1000):
                part = sums[start : start + 1000]
                indices = rng.integers(n, size=(len(part), n))
                part += counts[indices].sum(axis=1)
            seeds += n
        if not seeds:
            raise ValueError("Missing mode")
        yield from estimates(mode, "score", sums[:, :, 0], seeds, 0.2)
        wins += sums[:, :, 1]
        total += seeds
    yield from estimates("normalized", "winPP", wins, total, 100)


def tables(rows, study=None):
    study = study or plan()
    scores, paired = {}, []
    for pair in study.pairs:
        metrics, deltas = stage.tables(rows, pair)
        paired.extend(deltas)
        for row in metrics:
            key = tuple(row[k] for k in ("block", "cell", "stage", "replica"))
            if scores.setdefault(key, row) != row:
                raise ValueError("Inconsistent repeated score")
    estimates = {
        (r["cell"], r["candidate"], r["reference"]): r
        for r in paired
        if r["block"] == "both" and r["replica"] == "all"
    }
    adjusted = list(family(rows, study))
    for r in adjusted:
        pointwise = estimates[r["cell"], r["candidate"], r["reference"]]
        if r["metric"] == "score":
            expected = pointwise["scoreChange"]
        else:
            expected = pointwise["winPP"]
        if abs(expected - r["change"]) > 0.000051:
            raise ValueError("Pointwise and familywise estimates differ")
    return {"scores": list(scores.values()), "paired": paired, "family": adjusted}


def report(base=BASE, folder=None, study=None):
    study = study or plan()
    models, hashes = study.freeze(base)
    dest = base / "referee"
    if folder:
        pieces = []
        for name in study.stages:
            path = folder / name
            expected = {"timed": hashes["timed"], **{f"{name}{i}": hashes[f"{name}{i}"] for i in range(N)}}
            if read(path / "frozen.json") != expected:
                raise ValueError("Staged checkpoints differ from training")
            piece = common.read(path)
            ix.write_or_check(path / "starts.sha256", ref.digest(common.csv_bytes(piece)).encode(), False)
            pieces.append(piece)
        rows = ordered(pieces, models, study.design)
    else:
        rows = common.read(dest)
        stage.check(rows, study.design, models)
    results = tables(rows, study)
    data = common.csv_bytes(rows)
    summary = {
        "safety": 50,
        "opponent": "timed",
        "stages": study.stages,
        "weights": hashes,
        "blocks": study.design,
        "starts": len(rows),
        "ticks": sum(r["ticks"] for r in rows),
        "seeds": len({r["seed"] for r in rows}),
        "timeouts": sum(r["result"] == "timeout" for r in rows),
        "startsSHA256": ref.digest(data),
        "intervals": "Pointwise 95%, 5000 seed draws within block, level and mode. Both seats and all five fixed replicas stay together.",
        "normalized": "Equal mode weights. Deathmatch wins and Escape score / 1.8. Combined winPP uses raw wins in both modes.",
        "family": {
            "quantity": study.quantity,
            "draws": DRAWS,
            "comparisons": study.comparisons,
            "quantiles": [study.tail, 1 - study.tail],
            "method": "95% familywise Bonferroni percentile intervals from paired seed resamples within block, level and mode.",
        },
    }
    write = bool(folder and not dest.exists())
    if write:
        dest.mkdir(parents=True)
        (dest / "starts.csv.gz").write_bytes(gzip.compress(data, mtime=0))
    elif gzip.decompress((dest / "starts.csv.gz").read_bytes()) != data:
        raise ValueError("Archived records changed")
    for name, table in results.items():
        ix.write_or_check(dest / (name + ".csv"), common.csv_bytes(table), write)
    ix.write_or_check(dest / "study.json", (json.dumps(summary, indent=2) + "\n").encode(), write)
    for row in results["family"]:
        print(row, flush=True)
    return summary


def main(study, base, description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--models", type=Path, default=base)
    parser.add_argument(
        "--run", type=Path, help="Scratch directory for fresh or staged evaluation. Omit to verify."
    )
    parser.add_argument(
        "--stage", choices=study.stages, help="Play one frozen stage and defer joint scoring."
    )
    parser.add_argument("--jobs", type=int, choices=range(1, 9), default=1)
    args = parser.parse_args()
    if args.stage and not args.run:
        parser.error("--stage requires --run")
    folder = args.run.resolve() if args.run else None
    if folder:
        for name in (args.stage,) if args.stage else study.stages:
            simulate(folder, args.jobs, args.models.resolve(), name, study)
    if not args.stage:
        report(args.models.resolve(), folder, study)


if __name__ == "__main__":
    main(plan(), BASE, __doc__)
