"""Independent paired local benchmark for the unified v15 Horizon studies."""

import argparse
import gzip
import hashlib
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from itertools import product
from pathlib import Path

import numpy as np

import v15_joint_referee as joint
import v15_retention_referee as retention
import v15_sequence_referee as ref
from browser_qualifier import ROOT, bt, digest, read, starts

SOURCE = ROOT / "v15-horizon"
OUTPUT = ROOT / "v15-horizon-referee"
START = 4_294_940_000
DEV = range(4_230_000_000, 4_240_000_000)
N = 32
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N),
    "duel": [("duel", START + 2 * N, N), ("staff", START + 3 * N, N)],
}
PLAN = "c95c959514578fde015d51c2b55270cb1d0360b53be4d1d6890444b1d9320df2"
RIVALS = ("v14",)
CONTROLS = ("v14", "step0")
STUDIES = ("adaptive", "intent", "value", "replay")
UPDATES = tuple(f"{study}{step}" for study in STUDIES for step in range(1, 5))
MEASURED = CONTROLS + ("intent0",) + UPDATES


def audit(used):
    envelope = {"audit": bt.blocks(START, 192)}
    held = set(starts(DESIGN))
    prior_seeds = ref.historical_seeds()
    prior_seeds.update(starts(joint.prior.DESIGN))
    prior_seeds.update(read(joint.prior.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(retention.DESIGN))
    prior_seeds.update(read(retention.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(joint.DESIGN))
    prior_seeds.update(read(joint.SOURCE / "training.json")["seeds"])
    prior_seeds.update(starts(ref.DESIGN))
    prior_seeds.update(read(ref.MODEL.with_name("training.json"))["seeds"])
    if (
        digest(DESIGN) != PLAN
        or len(held) != 10 * N
        or max(held) >= 2**32
        or not held < set(starts(envelope))
        or any(s in DEV for s in prior_seeds | held)
        or len(used) != len(set(used))
        or any(s not in DEV for s in used)
    ):
        raise ValueError("Changed or overlapping seeds")
    ref.baseline.shared.audit(
        used, start=START, design=envelope, development=DEV, extra=prior_seeds
    )


def references():
    models, ids = retention.references()
    models["intent0"] = models["step0"][:-1] + [0.0] * 56 + [0.15]
    ids["intent0"] = digest(models["intent0"])
    return models, ids


def schedule(models, venue, rival, cell, first, n, *, arms):
    games, nets = ref.schedule(models, venue, rival, cell, first, n, arms=arms)
    for g in games:
        if g["candidate"] != "v14":
            # Pin the stochastic policy stream to opening and seat, including
            # the intent head. The combat engine has an independent stream.
            g["mixed"]["explore"] = (
                4 * g["seed"] + 2 * int(venue == "browser") + g["side"]
            ) & 0xFFFFFFFF
    return games, nets


def blocks():
    for venue, rival in product(("arena", "browser"), RIVALS):
        yield venue, rival, DESIGN[venue]


def duel_blocks(models, *, arms):
    roster = {a: None if a == "v14" else models[a] for a in arms}
    for rival in RIVALS:
        for cell, first, n in DESIGN["duel"]:
            yield rival, cell, (first, n, roster, cell == "staff", rival, False, True)


def panel(arms):
    return {
        "blocks": blocks,
        "schedule": partial(schedule, arms=arms),
        "duel_blocks": partial(duel_blocks, arms=arms),
    }


def simulate(folder, models, ids, jobs, arms):
    ref.simulate(folder, models, ids, jobs, **panel(arms))


def collect(folder, models, ids, arms):
    rows = ref.collect(folder, models, ids, **panel(arms))
    ref.validate(rows, design=DESIGN, rivals=RIVALS, arms=arms)
    return rows


def verify_training(rows, training, checkpoints, baseline):
    """Check complete schedules, terminal rewards and fixed-temperature updates."""
    expected_names = set(UPDATES)
    if (
        set(checkpoints) != {"step0", *expected_names}
        or checkpoints["step0"]["weights"] != baseline
        or set(training["studies"]) != set(STUDIES)
        or training["starts"] != len(rows)
        or sorted({r["seed"] for r in rows}) != training["seeds"]
    ):
        raise ValueError("Invalid checkpoint set or manifest")

    groups = defaultdict(dict)
    for r in rows:
        study, step = r["study"], r["stage"]
        key = tuple(r[k] for k in ("venue", "cell", "seed", "side", "rival", "arm"))
        group = groups[study, step]
        reward = (
            (r["alive"] + r["away"]) / 2 if r["cell"].startswith("escape") else r["win"]
        )
        if (
            key in group
            or r["phase"] != ("train" if step else "demo")
            or reward != r["reward"]
            or (r["timeout"] and reward)
        ):
            raise ValueError("Duplicate or invalid development outcome")
        group[key] = r

    for study in STUDIES:
        previous = (
            baseline[:-1] + [0.0] * 56 + [baseline[-1]]
            if study == "intent"
            else baseline
        )
        radius = 1
        stages = training["studies"][study]
        if len(stages) != 4:
            raise ValueError("Changed update count")
        for step in range(0 if study == "replay" else 1, 5):
            if step:
                w = checkpoints[f"{study}{step}"]["weights"]
                if (
                    np.shape(w) != (len(previous),)
                    or not np.isfinite(w).all()
                    or w[:290] != baseline[:290]
                    or w[-1] != 0.15
                    or not np.isclose(
                        float(np.linalg.norm(np.subtract(w, previous))),
                        stages[step - 1]["updateNorm"],
                    )
                ):
                    raise ValueError("Changed update, layout or temperature")
                if stages[step - 1]["radius"] != (
                    radius if study == "adaptive" else None
                ):
                    raise ValueError("Incorrect training radius")
                previous = w

            group = groups.pop((study, step), {})
            actors = ("actor",) if step else ("sequenceDemo", "expandingDemo")
            expected = {}
            for cell, first, n in bt.blocks(DEV.start + 10000 * step, 24):
                for i, v, side, arm in product(range(n), (0, 1), (0, 1), actors):
                    venue = ("arena", "browser")[v]
                    rival = joint.RIVALS[(i + v + step) % 3]
                    depth = None
                    if study == "adaptive" and cell.startswith("escape"):
                        low = 0 if radius == 1 else radius // 2 + 1
                        depth = int(
                            np.random.default_rng(first + i).integers(low, radius + 1)
                        )
                    expected[venue, cell, first + i, side, rival, arm] = depth
            if {key: r["depth"] for key, r in group.items()} != expected:
                raise ValueError("Unexpected development schedule or starting depth")
            if study == "adaptive":
                escaped = sum(
                    r["away"] for r in group.values() if r["cell"].startswith("escape")
                )
                if escaped >= 0.1 * 192:
                    radius = 2 * radius + 1
    if groups:
        raise ValueError("Unexpected development group")


def frozen():
    models, ids = references()
    training = read(SOURCE / "training.json")
    for filename, key in (("model.json", "modelSha256"), ("starts.json.gz", "sha256")):
        if (
            hashlib.sha256((SOURCE / filename).read_bytes()).hexdigest()
            != training[key]
        ):
            raise ValueError("Changed development files")
    if (
        training["temperature"] != 0.15
        or training["sourceSha256"]
        != hashlib.sha256((joint.prior.SOURCE / "model.json").read_bytes()).hexdigest()
    ):
        raise ValueError("Changed baseline or temperature")
    checkpoints = read(SOURCE / "model.json")
    with gzip.open(SOURCE / "starts.json.gz") as src:
        verify_training(json.load(src), training, checkpoints, models["step0"])
    for name in checkpoints:
        models[name] = checkpoints[name]["weights"]
        ids[name] = digest(models[name])
    ids["training"] = digest(training)
    return models, ids


def comparisons(group):
    return {
        a: ref.paired(
            group,
            measured=a,
            references=(*CONTROLS, "intent0")
            if a.startswith("intent") and a != "intent0"
            else CONTROLS
            if a != "step0"
            else RIVALS,
        )
        for a in MEASURED[1:]
    }


def report(rows, ids):
    ref.validate(rows, design=DESIGN, rivals=RIVALS, arms=MEASURED)
    cells = defaultdict(list)
    modes = defaultdict(list)
    loadouts = defaultdict(list)
    for r in rows:
        if r["panel"] == "duel" and not 0 <= r.get("delayedMutual", -1) <= r["mutual"]:
            raise ValueError("Missing or invalid knockout settlement")
        cells["/".join(r[k] for k in ("panel", "cell", "rival"))].append(r)
        key = r["panel"] + "/" + r["cell"].rstrip("023")
        modes[key].append(r)
        if r["panel"] == "browser":
            loadouts[key + "/" + r["stratum"]].append(r)

    def summary(group):
        result = {}
        for a in MEASURED:
            subset = [r for r in group if r["arm"] == a]
            score = ref.totals(subset)
            if subset[0]["panel"] != "arena":
                score["beforeContactTimeout"] = sum(
                    r["timeout"] for r in subset if r["contact"] < 0
                )
            result[a] = score
        return result

    return {
        "models": ids,
        "design": DESIGN,
        "safety": 50,
        "starts": len(rows),
        "seeds": len(set(starts(DESIGN))),
        "ticks": sum(r["ticks"] for r in rows),
        "delayedMutual": sum(r.get("delayedMutual", 0) for r in rows),
        "recordsSHA256": digest(rows),
        "cells": {k: summary(v) for k, v in cells.items()},
        "byMode": {k: summary(v) for k, v in modes.items()},
        "byLoadout": {
            k: {
                a: {
                    field: tot[field]
                    for field in (
                        "n",
                        "score",
                        "noContact",
                        "beforeContactTimeout",
                        "timeout",
                        "win",
                        "survived",
                        "ownExit",
                        "logout",
                    )
                }
                for a, tot in summary(v).items()
            }
            for k, v in sorted(loadouts.items())
        },
        "paired": {k: comparisons(v) for k, v in modes.items()},
        "pairedCells": {k: comparisons(v) for k, v in cells.items()},
        "transitions": {
            k: {a: retention.transitions(v, a) for a in MEASURED[2:]}
            for k, v in modes.items()
        },
    }


# Keep all stimuli common. These batches amortize process startup across
# checkpoints and do not alter the opening, opponent, or sampling stream.
BUNDLES = {
    "diagnostic": ("intent0",),
    "group0": UPDATES[::3],
    "group1": UPDATES[1::3],
    "group2": UPDATES[2::3],
}


def subset(ids, study):
    return {label: ids[label] for label in (*CONTROLS, *BUNDLES[study])}


def study_run(folder, models, ids, jobs, study):
    simulate(folder / study, models, subset(ids, study), jobs, BUNDLES[study])


def save(folder, output, models, ids):
    controls, ctrl_ids = ({a: d[a] for a in CONTROLS} for d in (models, ids))
    rows = collect(folder / "controls", controls, ctrl_ids, CONTROLS)
    for name, arms in BUNDLES.items():
        rows.extend(collect(folder / name, models, subset(ids, name), arms))
    receipt = report(rows, ids)
    output.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(
        rows, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    (output / "starts.json.gz").write_bytes(gzip.compress(blob, mtime=0))
    (output / "qualification.json").write_text(
        json.dumps(receipt, allow_nan=False, indent=2) + "\n"
    )


def verify(output, ids):
    with gzip.open(output / "starts.json.gz") as src:
        receipt = report(json.load(src), ids)
    if digest(receipt) != digest(read(output / "qualification.json")):
        raise ValueError("Referee receipt mismatch")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    for label in ("controls", "updates", "run", "collect"):
        mode.add_argument("--" + label, type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    parser.add_argument("--pools", type=int, choices=(1, 2, 3), default=1)
    args = parser.parse_args()
    folder = args.controls or args.updates or args.run or args.collect
    if args.controls or args.run:
        audit([DEV.start])
        controls, ids = references()
        ctrl_ids = {k: ids[k] for k in CONTROLS}
        simulate(folder / "controls", controls, ctrl_ids, args.jobs, CONTROLS)
        study_run(folder, controls, ids, args.jobs, "diagnostic")
        if args.controls:
            count = len(collect(folder / "controls", controls, ctrl_ids, CONTROLS))
            count += len(
                collect(
                    folder / "diagnostic",
                    controls,
                    subset(ids, "diagnostic"),
                    BUNDLES["diagnostic"],
                )
            )
            print("Verified controls", count)
            return
    models, ids = frozen()
    audit(read(SOURCE / "training.json")["seeds"])
    if args.updates or args.run:
        with ThreadPoolExecutor(max_workers=args.pools) as pool:
            tasks = [
                pool.submit(study_run, folder, models, ids, args.jobs, name)
                for name in BUNDLES
                if name != "diagnostic"
            ]
            for task in tasks:
                task.result()
    if folder:
        if frozen()[1] != ids:
            raise ValueError("Changed checkpoint during evaluation")
        save(folder, args.output, models, ids)
    summary = verify(args.output, ids)
    print("Verified", summary["starts"], "starts on", summary["seeds"], "fresh seeds")
    for name, group in summary["byMode"].items():
        print(name, {k: round(group[k]["score"], 4) for k in MEASURED})


if __name__ == "__main__":
    main()
