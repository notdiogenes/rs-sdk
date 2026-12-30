"""Independent paired local benchmark for the unified v15 follow-up."""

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

import v15_four_referee as prior
import v15_sequence_referee as ref
from browser_qualifier import ROOT, bt, digest, read, starts

SOURCE = ROOT / "v15-joint"
OUTPUT = ROOT / "v15-joint-referee"
START = 4_294_950_000
DEV = range(4_240_000_000, 4_249_000_000)
N = 16
DESIGN = {
    "arena": bt.blocks(START, N),
    "browser": bt.blocks(START + N, N),
    "duel": [("duel", START + 2 * N, N), ("staff", START + 3 * N, N)],
}
PLAN = "5622fcf0fe61b4f17ea08724d3decd2dc35257d255a52a0f4fb4c97587e16890"
RIVALS = ("v14", "v15", "sequence")
CONTROLS = (*RIVALS, "inference", "curriculum")
STUDIES = ("sampling", "distance", "balance", "branches")
DIAGNOSTICS = ("ordinary", "alternate1", "alternate2")
ADDITIONAL = STUDIES + DIAGNOSTICS
MEASURED = CONTROLS + ADDITIONAL
# Group measured arms in the same warm simulator only to amortize startup.
BUNDLES = {
    "temperatures": ("sampling", "alternate1", "alternate2"),
    "objectives": ("balance", "ordinary"),
    "trajectories": ("distance", "branches"),
}
TEMPS = {"t0": 0, "t15": 0.15, "t40": 0.40, "t75": 0.75}
VALIDATION_ARMS = {
    "sampling": set(TEMPS),
    "distance": {"step2", "step4"},
    "balance": {"pc2", "pc4", "plain2", "plain4"},
    "branches": {"step2", "step4"},
}
PRIOR_CHECKPOINTS = "834a82c39c3ee29c0b958ac537c72d26bbe6d1b8b4b91725a69c8c5eea46ed5c"


def audit(used):
    envelope = {"audit": bt.blocks(START, 192)}
    held = set(starts(DESIGN))
    prior_seeds = ref.historical_seeds()
    prior_seeds.update(starts(prior.DESIGN))
    prior_seeds.update(read(prior.SOURCE / "training.json")["seeds"])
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
    models, ids = prior.frozen()
    if digest(read(prior.SOURCE / "model.json")) != PRIOR_CHECKPOINTS:
        raise ValueError("Changed historical checkpoint")
    return {k: models[k] for k in CONTROLS}, {k: ids[k] for k in CONTROLS}


def blocks():
    for venue, rival in product(("arena", "browser"), RIVALS):
        yield venue, rival, DESIGN[venue]


def schedule(models, venue, rival, cell, first, n, *, arms):
    games, nets = ref.schedule(models, venue, rival, cell, first, n, arms=arms)
    for g in games:
        arm = g["candidate"]
        if len(models[arm]) == 1131 and models[arm][-1] > 0:
            g["mixed"]["explore"] = (
                g["seed"] * 4 + 2 * int(venue == "browser") + g["side"]
            ) & 0xFFFFFFFF
    return games, nets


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


def selection(training, rows, candidates, curriculum):
    """Rebuild the development objective from terminal outcomes and common openings."""
    if (
        set(candidates) != set(STUDIES)
        or set(training["studies"]) != set(STUDIES)
        or len(rows) != training["starts"]
        or sorted({r["seed"] for r in rows}) != sorted(training["seeds"])
    ):
        raise ValueError("Invalid development ledger")
    validation = defaultdict(lambda: defaultdict(dict))
    train_seeds = set()
    validation_seeds = set()
    for r in rows:
        name = r["study"]
        if name not in candidates:
            raise ValueError("Unknown workstream")
        if r["phase"] == "train":
            train_seeds.add(r["seed"])
            continue
        if r["phase"] != "validation":
            raise ValueError("Unknown training phase")
        validation_seeds.add(r["seed"])
        key = tuple(r[k] for k in ("venue", "cell", "seed", "side", "rival"))
        bucket = validation[name][r["arm"]]
        utility = (
            (r["alive"] + r["away"]) / 2 if r["cell"].startswith("escape") else r["win"]
        )
        if key in bucket or utility != r["reward"] or (r["timeout"] and utility):
            raise ValueError("Duplicate start or invalid development reward")
        bucket[key] = utility
    if train_seeds & validation_seeds:
        raise ValueError("Training and validation overlap")
    expected = set()
    # Same development split for all four panels. Keep the browser and
    # Arena loadouts and both measured seats paired by seed.
    for cell, first, n in bt.blocks(DEV.start, 18):
        for i, v, side in product(range(n), (0, 1), (0, 1)):
            expected.add(
                (("arena", "browser")[v], cell, first + i, side, RIVALS[(i + v) % 3])
            )
    for i, side in product(range(24), (0, 1)):
        expected.add(("duel", "duel", DEV.start + 5000 + i, side, RIVALS[i // 8]))
    output = {}
    for name in STUDIES:
        arms = candidates[name]
        info = training["studies"][name]
        scores = {}
        if set(arms) != set(validation[name]) or set(arms) != set(info["validation"]):
            raise ValueError("Incomplete validation")
        if set(arms) != VALIDATION_ARMS[name]:
            raise ValueError("Changed validation arms")
        for arm, w in arms.items():
            group = validation[name][arm]
            if (
                np.shape(w) != (1131,)
                or not np.isfinite(w).all()
                or w[-1] < 0
                or group.keys() != expected
            ):
                raise ValueError("Unpaired starts or invalid model")
            if name == "sampling":
                if w[:-1] != curriculum[:-1] or w[-1] != TEMPS[arm]:
                    raise ValueError("Sampling changed the frozen weights")
            elif w[-1] != 0.15:
                raise ValueError("Changed candidate temperature")
            bins = defaultdict(list)
            for (venue, cell, *_), reward in group.items():
                bins[venue, cell.rstrip("023")].append(reward)
            if set(bins) != {
                ("duel", "duel"),
                *product(("arena", "browser"), ("escape", "deathmatch")),
            }:
                raise ValueError("Wrong validation groups")
            score = float(np.mean([np.mean(v) for v in bins.values()]))
            if not np.isclose(info["validation"][arm], score):
                raise ValueError("Wrong validation fitness")
            if arm != "t0" and not arm.startswith("plain"):
                scores[arm] = score
        if (
            not scores
            or info["winner"] not in scores
            or not np.isclose(
                scores[info["winner"]], max(scores.values()), atol=1e-12, rtol=0
            )
        ):
            raise ValueError("Wrong validation winner")
        output[name] = arms[info["winner"]]
    return output


def temperatures(candidates, winner):
    other = [candidates[arm] for arm in TEMPS if arm not in ("t0", winner)]
    return {"alternate1": other[0], "alternate2": other[1]}


def frozen():
    models, ids = references()
    training = read(SOURCE / "training.json")
    candidates = read(SOURCE / "candidates.json")
    if (
        hashlib.sha256((SOURCE / "starts.json.gz").read_bytes()).hexdigest()
        != training["sha256"]
    ):
        raise ValueError("Development records changed")
    with gzip.open(SOURCE / "starts.json.gz") as src:
        winners = selection(training, json.load(src), candidates, models["curriculum"])
    model = read(SOURCE / "model.json")
    if set(model) != set(STUDIES) or any(
        model[k]["weights"] != w for k, w in winners.items()
    ):
        raise ValueError("Selected model changed")
    # No score or search on holdout. Keep the same update for the ordinary
    # gradient control and include both non-selected temperatures for diagnosis.
    step = training["studies"]["balance"]["winner"][-1]
    winners["ordinary"] = candidates["balance"]["plain" + step]
    winners.update(
        temperatures(candidates["sampling"], training["studies"]["sampling"]["winner"])
    )
    models.update(winners)
    ids.update({k: digest(w) for k, w in winners.items()})
    ids.update(training=digest(training), candidates=digest(candidates))
    return models, ids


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
        "sampledTemperatures": sorted(TEMPS.values()),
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
        "paired": {
            k: {
                a: ref.paired(
                    v,
                    measured=a,
                    references=(*CONTROLS, "ordinary") if a == "balance" else CONTROLS,
                )
                for a in ADDITIONAL
            }
            for k, v in modes.items()
        },
    }


def subset(ids, study):
    return {label: ids[label] for label in (*CONTROLS, *BUNDLES[study])}


def study_run(folder, models, ids, jobs, study):
    simulate(folder / study, models, subset(ids, study), jobs, BUNDLES[study])


def save(folder, output, models, ids):
    controls, ctrl_ids = references()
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
    for label in ("controls", "run", "candidates", "collect"):
        mode.add_argument("--" + label, type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--jobs", type=int, choices=(1, 2), default=2)
    parser.add_argument("--pools", type=int, choices=range(1, 4), default=1)
    parser.add_argument("--studies", nargs="+", choices=BUNDLES, default=tuple(BUNDLES))
    args = parser.parse_args()
    if args.controls or args.run:
        ctrl, ctrl_ids = references()
        audit([DEV.start])
        simulate(
            (args.controls or args.run) / "controls",
            ctrl,
            ctrl_ids,
            args.jobs,
            CONTROLS,
        )
        if args.controls:
            return
    models, ids = frozen()
    audit(read(SOURCE / "training.json")["seeds"])
    folder = args.candidates or args.run or args.collect
    if args.candidates or args.run:
        with ThreadPoolExecutor(max_workers=args.pools) as pool:
            tasks = [
                pool.submit(study_run, folder, models, ids, args.jobs, name)
                for name in args.studies
            ]
            for task in tasks:
                task.result()
    if args.candidates and set(args.studies) != set(BUNDLES):
        # Partial runs have no aggregate result. Use --collect when complete.
        for label in args.studies:
            saved = collect(folder / label, models, subset(ids, label), BUNDLES[label])
            print("Validated", label, len(saved))
        return
    if folder:
        if frozen()[1] != ids:
            raise ValueError("Candidate changed during qualification")
        save(folder, args.output, models, ids)
    receipt = verify(args.output, ids)
    print("Verified", receipt["starts"], "starts on", receipt["seeds"], "fresh seeds")
    for name, group in receipt["byMode"].items():
        print(name, {k: round(group[k]["score"], 4) for k in MEASURED})


if __name__ == "__main__":
    main()
