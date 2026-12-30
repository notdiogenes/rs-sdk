"""Independent paired local benchmark for the unified v15 Steady Combat retention study."""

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
import v15_sequence_referee as ref
from browser_qualifier import ROOT, bt, digest, read, starts

SOURCE = ROOT / "v15-retention"
OUTPUT = ROOT / "v15-retention-referee"
START = 4_294_960_000
DEV = range(4_250_000_000, 4_251_000_000)
N = 32
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N),
    "duel": [("duel", START + 2 * N, N), ("staff", START + 3 * N, N)],
}
PLAN = "01c6287f27b218e6dc41f4a4f9053403d6dea1183ed48acd2a18b61c455e6633"
RIVALS = ("v14",)
CONTROLS = ("v14", "step0")
UPDATES = ("step1", "step2", "step3", "step4")
MEASURED = CONTROLS + UPDATES
SAMPLED = "dc9f69fa7e7c298feb8f9e229db76583248da0dbf07b13641476763a9dd79482"


def audit(used):
    envelope = {"audit": bt.blocks(START, 192)}
    held = set(starts(DESIGN))
    prior_seeds = ref.historical_seeds()
    prior_seeds.update(starts(joint.prior.DESIGN))
    prior_seeds.update(read(joint.prior.SOURCE / "training.json")["seeds"])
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
    models, ids = joint.references()
    w = models["inference"]
    if ids["inference"] != SAMPLED or len(w) != 1131 or w[-1] != 0.15:
        raise ValueError("Changed baseline")
    return {"v14": models["v14"], "step0": w}, {"v14": ids["v14"], "step0": SAMPLED}


schedule = joint.schedule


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
    """Independently reconstruct the paired schedule and terminal rewards."""
    if (
        set(checkpoints) != set(MEASURED[1:])
        or checkpoints["step0"]["weights"] != baseline
        or len(training["stages"]) != len(UPDATES)
        or training["starts"] != len(rows)
        or sorted({r["seed"] for r in rows}) != training["seeds"]
    ):
        raise ValueError("Invalid checkpoint set or training manifest")
    previous = baseline
    for key, stage in zip(UPDATES, training["stages"], strict=True):
        w = checkpoints[key]["weights"]
        if (
            np.shape(w) != (1131,)
            or not np.isfinite(w).all()
            or w[:290] != baseline[:290]
            or w[-1] != 0.15
        ):
            raise ValueError("Changed model layout, backbone or temperature")
        if not np.isclose(
            float(np.linalg.norm(np.subtract(w, previous))), stage["updateNorm"]
        ):
            raise ValueError("Changed update norm")
        previous = w
    expected = set()
    for step in range(1, 5):
        for cell, first, n in bt.blocks(DEV.start + 10000 * step, 24):
            for i, v, side in product(range(n), (0, 1), (0, 1)):
                venue = ("arena", "browser")[v]
                rival = joint.RIVALS[(i + v + step) % 3]
                depth = None
                if cell.startswith("escape") and (i // 3 + step) % 2 == 0:
                    depth = int(np.random.default_rng(first + i).integers(2**step))
                expected.add((step, venue, cell, first + i, side, rival, depth))
    for r in rows:
        key = tuple(
            r[k] for k in ("stage", "venue", "cell", "seed", "side", "rival", "depth")
        )
        reward = (
            (r["alive"] + r["away"]) / 2 if r["cell"].startswith("escape") else r["win"]
        )
        if (
            key not in expected
            or r["phase"] != "train"
            or r["study"] != "retention"
            or r["arm"] != "actor"
            or reward != r["reward"]
            or (r["timeout"] and reward)
        ):
            raise ValueError("Unexpected development start or terminal reward")
        expected.remove(key)
    if expected:
        raise ValueError("Missing development start")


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
    for name in UPDATES:
        models[name] = checkpoints[name]["weights"]
        ids[name] = digest(models[name])
    ids["training"] = digest(training)
    return models, ids


def transitions(group, measured):
    """Loss, gain and retained outcomes on the very same starts as step zero."""
    baseline = {(r["seed"], r["side"]): r for r in group if r["arm"] == "step0"}
    pairs = [(baseline[r["seed"], r["side"]], r) for r in group if r["arm"] == measured]
    return {
        "gained": sum(b["utility"] > a["utility"] for a, b in pairs),
        "lost": sum(b["utility"] < a["utility"] for a, b in pairs),
        "held": sum(b["utility"] == a["utility"] for a, b in pairs),
        "baselineWinsRetained": sum(a["win"] and b["win"] for a, b in pairs),
        "actionDigestChanged": sum(
            a["actionDigest"] != b["actionDigest"] for a, b in pairs
        ),
        "choiceHashChanged": sum(
            a["v15"]["hash"] != b["v15"]["hash"] for a, b in pairs
        ),
    }


def comparisons(group):
    return {
        a: ref.paired(
            group, measured=a, references=CONTROLS if a != "step0" else RIVALS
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
            k: {a: transitions(v, a) for a in UPDATES} for k, v in modes.items()
        },
    }


BUNDLES = {"early": UPDATES[:2], "late": UPDATES[2:]}


def subset(ids, study):
    return {label: ids[label] for label in (*CONTROLS, *BUNDLES[study], "training")}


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
    parser.add_argument("--pools", type=int, choices=(1, 2), default=2)
    args = parser.parse_args()
    folder = args.controls or args.updates or args.run or args.collect
    if args.controls or args.run:
        audit([DEV.start])
        controls, ids = references()
        simulate(folder / "controls", controls, ids, args.jobs, CONTROLS)
        if args.controls:
            print(
                "Verified controls",
                len(collect(folder / "controls", controls, ids, CONTROLS)),
            )
            return
    models, ids = frozen()
    audit(read(SOURCE / "training.json")["seeds"])
    if args.updates or args.run:
        with ThreadPoolExecutor(max_workers=args.pools) as pool:
            tasks = [
                pool.submit(study_run, folder, models, ids, args.jobs, name)
                for name in BUNDLES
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
